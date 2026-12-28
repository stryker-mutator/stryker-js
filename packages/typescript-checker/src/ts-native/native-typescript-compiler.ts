import fs from 'fs';
import path from 'path';

import type { API, CompilerOptions, Snapshot } from '@typescript/native/sync';
import { propertyPath } from '@stryker-mutator/util';
import { Mutant, StrykerOptions } from '@stryker-mutator/api/core';
import { Logger } from '@stryker-mutator/api/logging';
import { tokens, commonTokens } from '@stryker-mutator/api/plugin';

import * as pluginTokens from '../plugin-tokens.js';
import type { TypescriptModule } from '../typescript-module.js';
import { overrideNativeOptions, toPosixFileName } from '../tsconfig-helpers.js';

import { positionToOffset } from './text-helpers.js';

/**
 * Type checks mutants with the native TypeScript API.
 *
 * With project references, every project in the reference graph is opened in the
 * same snapshot. The native API resolves referenced projects from their sources
 * (like an editor does), so no `--build` step or emitted declarations are needed.
 */
export class NativeTypescriptCompiler {
  public static inject = tokens(
    commonTokens.logger,
    commonTokens.options,
    pluginTokens.typescriptModule,
  );

  private readonly tsconfigFile: string;
  private readonly files = new Map<string, string>();
  /** The projects (by tsconfig file) whose program contains a file. */
  private readonly projectsByFile = new Map<string, Set<string>>();
  private session?: {
    api: API;
    baseline: Snapshot;
    singleProjectOptions?: CompilerOptions;
    sync: typeof import('@typescript/native/sync');
  };

  constructor(
    private readonly log: Logger,
    options: StrykerOptions,
    private readonly typescriptModule: TypescriptModule,
  ) {
    this.tsconfigFile = toPosixFileName(path.resolve(options.tsconfigFile));
  }

  public async init(): Promise<string> {
    this.guardTSConfigFileExists();
    const { sync, createFileSystemLayer } =
      await this.typescriptModule.loadNative();
    this.log.debug(
      'Starting the native TypeScript compiler on project "%s"',
      this.tsconfigFile,
    );
    const api = new sync.API({ cwd: process.cwd() });
    try {
      const configs = this.readProjectGraph(api);
      const useBuildMode = configs.size > 1;
      // Single-project checking forces noEmit. Read the original, inherited
      // options once so this override cannot hide declaration diagnostics.
      const singleProjectOptions = useBuildMode
        ? undefined
        : api.parseConfigFile(this.tsconfigFile).options;
      const overrides = [...configs]
        // Let TypeScript report malformed configuration using the original file.
        .filter(([, parsed]) => parsed && !parsed.error)
        .map(
          ([configFile, parsed]) =>
            [configFile, overrideNativeOptions(parsed!, useBuildMode)] as [
              string,
              string,
            ],
        );
      if (useBuildMode) {
        this.log.debug(
          'Opening %d projects in the project reference graph: %s',
          configs.size,
          [...configs.keys()].join(', '),
        );
      }
      const baseline = api.createSnapshot({
        openProjects: [...configs.keys()],
        fileSystem: overrides.length
          ? createFileSystemLayer(overrides)
          : undefined,
      });
      this.session = { api, baseline, sync, singleProjectOptions };
    } catch (error) {
      api.close();
      throw error;
    }

    // Capture imported files as well as roots before any mutation changes imports.
    const { baseline } = this.session;
    for (const project of baseline.getProjects()) {
      const projectName = this.projectName(project);
      const sources = project.program
        .getSourceFileNames()
        .map(toPosixFileName)
        .filter(
          (file) =>
            !/\.d\.[cm]?ts$/i.test(file) && !file.includes('/node_modules/'),
        );
      await Promise.all(
        sources.map(async (file) => {
          if (!this.files.has(file)) {
            this.files.set(file, await fs.promises.readFile(file, 'utf8'));
          }
        }),
      );
      for (const file of sources) {
        let projects = this.projectsByFile.get(file);
        if (!projects) {
          projects = new Set();
          this.projectsByFile.set(file, projects);
        }
        projects.add(projectName);
      }
    }
    return this.diagnostics(baseline);
  }

  /**
   * Type checks the mutant in every project that contains its file.
   * @returns the formatted errors, or an empty string when there are none or
   * when the file is not part of any TypeScript project.
   */
  public check(mutant: Mutant): string {
    const { api, baseline } = this.session!;
    const file = toPosixFileName(path.resolve(mutant.fileName));
    const source = this.files.get(file);
    if (source === undefined) {
      // Not type checked (for example a loose JS file with its own tests),
      // so the mutant cannot cause a type error.
      return '';
    }
    const start = positionToOffset(source, mutant.location.start);
    const end = positionToOffset(source, mutant.location.end);
    const text =
      source.slice(0, start) + mutant.replacement + source.slice(end);

    const affectedProjects = this.projectsByFile.get(file);
    let errors = '';
    // runWithTemporaryFileUpdate disposes the temporary snapshot when the callback
    // returns, so format the errors while it (and its source positions) is still live.
    // Only projects that contain the mutated file can get new errors.
    api.runWithTemporaryFileUpdate(baseline, file, text, (snapshot) => {
      errors = this.diagnostics(snapshot, affectedProjects);
    });
    return errors;
  }

  public isProjectFile(fileName: string): boolean {
    return this.files.has(toPosixFileName(path.resolve(fileName)));
  }

  public dispose(): void {
    const session = this.session;
    this.session = undefined;
    this.files.clear();
    this.projectsByFile.clear();
    try {
      session?.baseline.dispose();
    } finally {
      session?.api.close();
    }
  }

  private diagnostics(snapshot: Snapshot, projects?: Set<string>): string {
    const { api, sync, singleProjectOptions } = this.session!;
    const errorCategory: number = sync.DiagnosticCategory.Error;
    const isError = (diagnostic: { category: number }) =>
      diagnostic.category === errorCategory;
    const errors = snapshot
      .getProjects()
      .filter((project) => !projects || projects.has(this.projectName(project)))
      .flatMap(({ program }) => {
        const diagnostics = [
          ...program.getConfigFileParsingDiagnostics(),
          ...program.getProgramDiagnostics(),
          ...program.getGlobalDiagnostics(),
          ...program.getSyntacticDiagnostics(),
          ...program.getSemanticDiagnostics(),
        ].filter(isError);
        const { declaration, composite, noEmit, noEmitOnError } =
          singleProjectOptions ?? program.getCompilerOptions();
        // TypeScript checks the declared API even with noEmit, unless errors
        // in this program already prevent the declaration pass.
        if (
          (declaration || composite) &&
          (diagnostics.length === 0 || !(noEmit || noEmitOnError))
        ) {
          return diagnostics.concat(
            program.getDeclarationDiagnostics().filter(isError),
          );
        }
        return diagnostics;
      });

    // Program and global diagnostics can report the same error, and so can
    // projects that share a file through a project reference.
    return sync.formatDiagnostics(
      sync.sortAndDeduplicateDiagnostics(errors),
      api,
    );
  }

  /**
   * Reads the configured tsconfig file and, transitively, every project it references.
   * A referenced tsconfig that cannot be read is still opened, so TypeScript reports it.
   * @returns the parsed config by (posix) tsconfig file name, in discovery order.
   */
  private readProjectGraph(
    api: API,
  ): Map<string, ReturnType<API['readConfigFile']> | undefined> {
    const configs = new Map<
      string,
      ReturnType<API['readConfigFile']> | undefined
    >();
    const queue = [this.tsconfigFile];
    for (let configFile; (configFile = queue.shift());) {
      if (configs.has(configFile)) {
        continue;
      }
      if (!fs.existsSync(configFile)) {
        configs.set(configFile, undefined);
        continue;
      }
      const parsed = api.readConfigFile(configFile);
      configs.set(configFile, parsed);
      const references: unknown = (
        parsed.config as { references?: unknown } | undefined
      )?.references;
      if (!parsed.error && Array.isArray(references)) {
        for (const reference of references as { path?: unknown }[]) {
          if (typeof reference?.path === 'string') {
            queue.push(
              resolveProjectReferencePath(
                path.dirname(configFile),
                reference.path,
              ),
            );
          }
        }
      }
    }
    return configs;
  }

  private projectName(project: {
    configFileName?: string;
    id: unknown;
  }): string {
    return project.configFileName
      ? toPosixFileName(project.configFileName)
      : String(project.id);
  }

  private guardTSConfigFileExists() {
    if (!fs.existsSync(this.tsconfigFile)) {
      throw new Error(
        `The tsconfig file does not exist at: "${path.resolve(
          this.tsconfigFile,
        )}". Please configure the tsconfig file in your stryker.conf file using "${propertyPath<StrykerOptions>()('tsconfigFile')}"`,
      );
    }
  }
}

/** Same rule as TypeScript: a reference to a directory means its tsconfig.json. */
function resolveProjectReferencePath(fromDir: string, reference: string) {
  const resolved = path.resolve(fromDir, reference);
  return toPosixFileName(
    resolved.endsWith('.json')
      ? resolved
      : path.join(resolved, 'tsconfig.json'),
  );
}
