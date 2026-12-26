import fs from 'fs';
import path from 'path';

import type { API, Snapshot } from '@typescript/native/sync';
import { propertyPath } from '@stryker-mutator/util';
import { Mutant, StrykerOptions } from '@stryker-mutator/api/core';
import { Logger } from '@stryker-mutator/api/logging';
import { tokens, commonTokens } from '@stryker-mutator/api/plugin';

import * as pluginTokens from '../plugin-tokens.js';
import type { TypescriptModule } from '../typescript-module.js';
import { overrideOptions, toPosixFileName } from '../tsconfig-helpers.js';

import { positionToOffset } from './text-helpers.js';

/** Native checking supports one project at a time. */
export class NativeTypescriptCompiler {
  public static inject = tokens(
    commonTokens.logger,
    commonTokens.options,
    pluginTokens.typescriptModule,
  );

  private readonly tsconfigFile: string;
  private readonly files = new Map<string, string>();
  private session?: {
    api: API;
    baseline: Snapshot;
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
      const parsed = api.readConfigFile(this.tsconfigFile);
      if (
        parsed.config &&
        typeof parsed.config === 'object' &&
        'references' in parsed.config
      ) {
        throw new Error(
          `Project references (in "${this.tsconfigFile}") are not supported by the native TypeScript checker. Use a tsconfig file without "references" or install TypeScript 6 for the classic checker.`,
        );
      }
      const baseline = api.createSnapshot({
        openProjects: [this.tsconfigFile],
        // Let TypeScript report malformed configuration using the original file.
        fileSystem: parsed.error
          ? undefined
          : createFileSystemLayer([
              [this.tsconfigFile, overrideOptions(parsed, false)],
            ]),
      });
      this.session = { api, baseline, sync };
    } catch (error) {
      api.close();
      throw error;
    }

    // Capture imported files as well as roots before any mutation changes imports.
    const { baseline } = this.session;
    for (const project of baseline.getProjects()) {
      const sources = project.program
        .getSourceFileNames()
        .map(toPosixFileName)
        .filter(
          (file) =>
            !/\.d\.[cm]?ts$/i.test(file) && !file.includes('/node_modules/'),
        );
      await Promise.all(
        sources.map(async (file) => {
          this.files.set(file, await fs.promises.readFile(file, 'utf8'));
        }),
      );
    }
    return this.diagnostics(baseline);
  }

  public check(mutant: Mutant): string {
    const { api, baseline } = this.session!;
    const file = toPosixFileName(path.resolve(mutant.fileName));
    const source = this.files.get(file);
    if (source === undefined) {
      throw new Error(
        `Cannot mutate file "${file}" because it is not part of the TypeScript project.`,
      );
    }
    const start = positionToOffset(source, mutant.location.start);
    const end = positionToOffset(source, mutant.location.end);
    const text =
      source.slice(0, start) + mutant.replacement + source.slice(end);

    // TypeScript restores the baseline when this callback returns. Format the
    // errors while the temporary snapshot and its source positions are live.
    let errors = '';
    api.runWithTemporaryFileUpdate(baseline, file, text, (snapshot) => {
      errors = this.diagnostics(snapshot);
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
    try {
      session?.baseline.dispose();
    } finally {
      session?.api.close();
    }
  }

  private diagnostics(snapshot: Snapshot): string {
    const { api, sync } = this.session!;
    const errorCategory: number = sync.DiagnosticCategory.Error;
    const errors = snapshot
      .getProjects()
      .flatMap(({ program }) => [
        ...program.getConfigFileParsingDiagnostics(),
        ...program.getProgramDiagnostics(),
        ...program.getGlobalDiagnostics(),
        ...program.getSyntacticDiagnostics(),
        ...program.getSemanticDiagnostics(),
      ])
      .filter((diagnostic) => diagnostic.category === errorCategory);

    // Program and global diagnostics can report the same error.
    return sync.formatDiagnostics(
      sync.sortAndDeduplicateDiagnostics(errors),
      api,
    );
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
