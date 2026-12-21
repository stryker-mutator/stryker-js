import semver from 'semver';
import ts from 'typescript';

// Resolve the version and both native entry points from the same TypeScript peer.
export const typescriptModule = {
  version: ts.version,
  async importModule(specifier: string): Promise<unknown> {
    return import(specifier);
  },
};

export function getCompilerKind(): 'classic' | 'native' {
  const { version } = typescriptModule;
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
    `Unsupported typescript@${version}. Install TypeScript 7.1 or later for the native checker, or TypeScript 3.6 through 6.x for the classic checker.`,
  );
}

export async function loadTypescriptNative() {
  async function load<T>(specifier: string): Promise<T> {
    try {
      return (await typescriptModule.importModule(specifier)) as T;
    } catch (cause) {
      throw new Error(
        `Could not load "${specifier}" from typescript@${typescriptModule.version}. Check your TypeScript installation.`,
        { cause },
      );
    }
  }

  const sync =
    await load<typeof import('@typescript/native/sync')>('typescript/sync');
  const { createFileSystemLayer } =
    await load<typeof import('@typescript/native/fs')>('typescript/fs');
  return { sync, createFileSystemLayer };
}
