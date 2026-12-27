import { createRequire } from 'module';
import path from 'path';
import { pathToFileURL } from 'url';

import semver from 'semver';
import type ts from 'typescript';

export function getCompilerKind(
  name: string,
  version: string,
): 'classic' | 'native' {
  if (semver.satisfies(version, '>=7.1.0')) {
    return 'native';
  }
  // Keep classic prereleases working (#4738), but exclude even the first 7.0 prerelease.
  if (
    semver.satisfies(version, '>=3.6.0 <7.0.0-0', { includePrerelease: true })
  ) {
    return 'classic';
  }
  throw new Error(
    `Unsupported ${name}@${version}. Install TypeScript 7.1 or later for the native checker, or TypeScript 3.6 through 6.x for the classic checker.`,
  );
}

// The plugin can live outside the project, especially in pnpm's virtual store.
// Resolve from the tsconfig file, so the compiler belongs to the checked project
// (even when Stryker runs from a monorepo root), and bind resolution once per
// checker so both APIs use the same installation.
export class TypescriptModule {
  private readonly require: NodeJS.Require;
  private readonly directory: string;
  private readonly version: string;
  public readonly kind: 'classic' | 'native';

  constructor(
    private readonly name: string,
    tsconfigFile: string,
  ) {
    const tsconfigFileName = path.resolve(tsconfigFile);
    this.require = createRequire(tsconfigFileName);
    const manifest = `${name}/package.json`;
    try {
      const file = this.require.resolve(manifest);
      this.directory = path.dirname(file);
      this.version = (this.require(file) as { version: string }).version;
    } catch (cause) {
      throw new Error(
        `Could not load "${manifest}" from "${path.dirname(tsconfigFileName)}" (the directory of the tsconfig file). Check typescriptChecker.typescriptModule.`,
        { cause },
      );
    }
    this.kind = getCompilerKind(name, this.version);
  }

  public loadClassic(): typeof ts {
    return this.require(this.resolve(this.name)) as typeof ts;
  }

  public async loadNative() {
    const sync =
      await this.importModule<typeof import('@typescript/native/sync')>('sync');
    const { createFileSystemLayer } =
      await this.importModule<typeof import('@typescript/native/fs')>('fs');
    return { sync, createFileSystemLayer };
  }

  private resolve(specifier: string): string {
    const file = this.require.resolve(specifier);
    // Node can find a missing entry point in a parent project's node_modules.
    if (!file.startsWith(this.directory + path.sep)) {
      throw new Error(
        `"${specifier}" resolved outside the selected TypeScript installation at "${this.directory}".`,
      );
    }
    return file;
  }

  private async importModule<T>(entry: 'sync' | 'fs'): Promise<T> {
    const specifier = `${this.name}/${entry}`;
    try {
      const url = pathToFileURL(this.resolve(specifier));
      return (await import(url.href)) as T;
    } catch (cause) {
      throw new Error(
        `Could not load "${specifier}" from ${this.name}@${this.version}. Check your TypeScript installation.`,
        { cause },
      );
    }
  }
}
