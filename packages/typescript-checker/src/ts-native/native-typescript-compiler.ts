import fs from 'fs';
import path from 'path';

import type { API, Snapshot } from '@typescript/native/sync';
import type {
  API as PreviewAPI,
  Snapshot as PreviewSnapshot,
} from 'typescript-7-0/unstable/sync';
import ts from 'typescript';
import { propertyPath } from '@stryker-mutator/util';
import { Mutant, StrykerOptions } from '@stryker-mutator/api/core';
import { Logger } from '@stryker-mutator/api/logging';
import { tokens, commonTokens } from '@stryker-mutator/api/plugin';

import { overrideOptions, toPosixFileName } from '../tsconfig-helpers.js';
import * as pluginTokens from '../plugin-tokens.js';

import { loadTypescriptNative } from './load-typescript-native.js';
import {
  diagnosticCategoryError,
  NativeDiagnostic,
  toNativeDiagnostic,
} from './native-diagnostic.js';
import { PositionConverter } from './position-converter.js';
import { NativeFileSystem } from './native-file-system.js';

type Session =
  | { kind: 'preview'; api: PreviewAPI; previousFile?: string }
  | {
      kind: 'stable';
      api: API;
      baseline: Snapshot;
    };

/** Native checking is opt-in and supports one project at a time. */
export class NativeTypescriptCompiler {
  public static inject = tokens(
    commonTokens.logger,
    commonTokens.options,
    pluginTokens.fs,
  );

  private readonly tsconfigFile: string;
  private session?: Session;

  constructor(
    private readonly log: Logger,
    private readonly options: StrykerOptions,
    private readonly fs: NativeFileSystem,
  ) {
    this.tsconfigFile = toPosixFileName(
      path.resolve(this.options.tsconfigFile),
    );
  }

  /**
   * Starts the native TypeScript compiler and performs a dry run
   */
  public async init(): Promise<NativeDiagnostic[]> {
    this.guardTSConfigFileExists();
    const native = await loadTypescriptNative();
    this.log.debug(
      'Starting the native TypeScript compiler on project "%s"',
      this.tsconfigFile,
    );
    if (native.kind === 'preview') {
      const config = ts.readConfigFile(this.tsconfigFile, ts.sys.readFile);
      await this.adjustConfig(config);
      const api = new native.API({
        fs: this.fs.tsFileSystem,
        cwd: process.cwd(),
      });
      this.session = { kind: 'preview', api };
      return this.checkPreview(api);
    }

    const api = new native.API({ cwd: process.cwd() });
    try {
      await this.adjustConfig(api.readConfigFile(this.tsconfigFile));
      const baseline = api.createSnapshot({
        openProjects: [this.tsconfigFile],
        fileSystem: native.createFileSystemLayer([...this.fs.projectFiles]),
      });
      this.session = { kind: 'stable', api, baseline };
    } catch (error) {
      api.close();
      throw error;
    }

    // A file can enter the program through an import without being a root file.
    // Determine membership once, before any mutation changes imports.
    const { baseline } = this.session;
    for (const project of baseline.getProjects()) {
      const sources = project.program
        .getSourceFileNames()
        .filter(
          (file) =>
            !/\.d\.[cm]?ts$/i.test(file) &&
            !toPosixFileName(file).includes('/node_modules/'),
        );
      await Promise.all(sources.map((file) => this.fs.markProjectFile(file)));
    }
    return this.diagnostics(baseline);
  }

  private async adjustConfig(parsed: { config?: unknown; error?: unknown }) {
    if (parsed.error) {
      return; // Let the compiler report the original configuration diagnostic.
    }
    const { config } = parsed;
    if (config && typeof config === 'object' && 'references' in config) {
      throw new Error(
        `Project references (in "${this.tsconfigFile}") are not supported with "typescriptChecker": { "experimentalNativePreview": true }. Please configure a tsconfig file without "references", or disable the native preview.`,
      );
    }
    await this.fs.markProjectFile(
      this.tsconfigFile,
      overrideOptions(parsed, false),
    );
  }

  public async check(mutant: Mutant): Promise<NativeDiagnostic[]> {
    const session = this.session!;
    const change = { ...mutant, fileName: path.resolve(mutant.fileName) };
    if (session.kind === 'stable') {
      const [file, text] = this.fs.mutation(change);
      const errors: NativeDiagnostic[] = [];
      // TypeScript updates the program from the clean baseline and disposes
      // the temporary snapshot as soon as this synchronous callback returns.
      session.api.runWithTemporaryFileUpdate(
        session.baseline,
        file,
        text,
        (snapshot) => {
          errors.push(
            ...this.diagnostics(snapshot, {
              file,
              positions: new PositionConverter(text),
            }),
          );
        },
      );
      return errors;
    }

    const file = toPosixFileName(change.fileName);
    const changedFiles = new Set([file]);
    if (session.previousFile) {
      this.fs.restore(session.previousFile);
      changedFiles.add(session.previousFile);
    }
    this.fs.mutate(change);
    session.previousFile = file;
    return this.checkPreview(session.api, [...changedFiles]);
  }

  /**
   * Determines whether or not the given file is part of the opened typescript project
   */
  public isProjectFile(fileName: string): boolean {
    return this.fs.projectFiles.has(toPosixFileName(path.resolve(fileName)));
  }

  public dispose(): void {
    const session = this.session;
    this.session = undefined;
    if (session?.kind === 'stable') {
      session.baseline.dispose();
    }
    session?.api.close();
  }

  private async checkPreview(api: PreviewAPI, changedFiles?: string[]) {
    const snapshot = api.updateSnapshot({
      openProject: this.tsconfigFile,
      fileChanges: changedFiles && { changed: changedFiles },
    });
    try {
      for (const project of snapshot.getProjects()) {
        await Promise.all(
          project.rootFiles.map((file) => this.fs.markProjectFile(file)),
        );
      }
      return this.diagnostics(snapshot);
    } finally {
      snapshot.dispose();
    }
  }

  private diagnostics(
    snapshot: Snapshot | PreviewSnapshot,
    change?: { file: string; positions: PositionConverter },
  ): NativeDiagnostic[] {
    const diagnostics: NativeDiagnostic[] = [];
    for (const project of snapshot.getProjects()) {
      diagnostics.push(
        ...[
          ...project.program.getConfigFileParsingDiagnostics(),
          ...project.program.getSyntacticDiagnostics(),
          ...project.program.getSemanticDiagnostics(),
        ]
          .filter(
            (diagnostic) => diagnostic.category === diagnosticCategoryError,
          )
          .map((diagnostic) =>
            toNativeDiagnostic(
              diagnostic,
              change &&
                diagnostic.fileName &&
                toPosixFileName(diagnostic.fileName) === change.file
                ? change.positions
                : this.fs.getPositionConverter(diagnostic.fileName),
            ),
          ),
      );
    }
    return diagnostics;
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
