import semver from 'semver';
import ts from 'typescript';

// Keep both APIs optional. Importing the checker must also work with classic TypeScript.
export const nativeModuleLoader = {
  async importModule(specifier: string): Promise<unknown> {
    return import(specifier);
  },
};

export async function loadTypescriptNative(version = ts.version) {
  const direct = semver.gte(version, '7.1.0');
  const name = direct ? 'typescript' : '@typescript/native';
  try {
    if (!direct) {
      const native = (await nativeModuleLoader.importModule(
        '@typescript/native',
      )) as typeof import('@typescript/native');
      if (semver.satisfies(native.version, '~7.0.0')) {
        const { API } = (await nativeModuleLoader.importModule(
          '@typescript/native/unstable/sync',
        )) as typeof import('typescript-7-0/unstable/sync');
        return { kind: 'preview', API } as const;
      }
    }

    const { API } = (await nativeModuleLoader.importModule(
      `${name}/sync`,
    )) as typeof import('@typescript/native/sync');
    const { createFileSystemLayer } = (await nativeModuleLoader.importModule(
      `${name}/fs`,
    )) as typeof import('@typescript/native/fs');
    return { kind: 'stable', API, createFileSystemLayer } as const;
  } catch (cause) {
    throw new Error(
      `Could not load the native TypeScript compiler from "${name}". Install TypeScript 7.1 directly or install it alongside classic TypeScript with "npm install --save-dev @typescript/native@npm:typescript@7.1.2".`,
      { cause },
    );
  }
}
