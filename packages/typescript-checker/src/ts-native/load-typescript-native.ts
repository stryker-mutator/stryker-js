import semver from 'semver';
import ts from 'typescript';

// Defer the native imports so a classic installation needs no alias.
export const nativeModuleLoader = {
  async importModule(specifier: string): Promise<unknown> {
    return import(specifier);
  },
};

export async function loadTypescriptNative(version = ts.version) {
  const direct = semver.major(version) >= 7;
  const name = direct ? 'typescript' : '@typescript/native';
  const install = direct
    ? 'typescript@7.1.2'
    : '@typescript/native@npm:typescript@7.1.2';

  async function load<T>(specifier: string): Promise<T> {
    try {
      return (await nativeModuleLoader.importModule(specifier)) as T;
    } catch (cause) {
      throw new Error(
        `Could not load "${specifier}". Install the native compiler with "npm install --save-dev ${install}".`,
        { cause },
      );
    }
  }

  const nativeVersion = direct
    ? version
    : (await load<typeof import('@typescript/native')>(name)).version;
  if (!semver.satisfies(nativeVersion, '>=7.1.0 <8')) {
    throw new Error(
      `The native checker requires TypeScript >=7.1.0 <8. Found ${name}@${nativeVersion}. Run "npm install --save-dev ${install}".`,
    );
  }

  const sync = await load<typeof import('@typescript/native/sync')>(
    `${name}/sync`,
  );
  const { createFileSystemLayer } = await load<
    typeof import('@typescript/native/fs')
  >(`${name}/fs`);
  return { sync, createFileSystemLayer };
}
