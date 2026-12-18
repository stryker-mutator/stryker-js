import { expect } from 'chai';
import sinon from 'sinon';

import {
  loadTypescriptNative,
  nativeModuleLoader,
} from '../../../src/ts-native/load-typescript-native.js';

describe(loadTypescriptNative.name, () => {
  it('should use the public entry points without requiring an alias for a direct install', async () => {
    const load = sinon.stub(nativeModuleLoader, 'importModule').resolves({});
    const compiler = await loadTypescriptNative('7.1.2');
    expect(compiler.kind).eq('stable');
    expect(load.args).deep.eq([['typescript/sync'], ['typescript/fs']]);
  });

  it('should load the installed alias alongside classic TypeScript', async () => {
    const load = sinon.spy(nativeModuleLoader, 'importModule');
    const compiler = await loadTypescriptNative();
    expect(compiler.kind).eq('stable');
    expect(load.args).deep.eq([
      ['@typescript/native'],
      ['@typescript/native/sync'],
      ['@typescript/native/fs'],
    ]);
  });

  it('should explain how to install the missing alias and retain the cause', async () => {
    const cause = new Error('Module not found');
    sinon.stub(nativeModuleLoader, 'importModule').rejects(cause);
    const error = await loadTypescriptNative().catch(
      (reason: unknown) => reason,
    );
    expect(error).instanceOf(Error);
    expect(error)
      .property('message')
      .that.includes('@typescript/native@npm:typescript@7.1.2');
    expect(error).property('cause', cause);
  });

  it('should preserve a failed direct import without falling back to a different compiler', async () => {
    const cause = new Error('Failed loading the filesystem');
    const load = sinon.stub(nativeModuleLoader, 'importModule');
    load.onFirstCall().resolves({});
    load.onSecondCall().rejects(cause);
    const error = await loadTypescriptNative('7.1.2').catch(
      (reason: unknown) => reason,
    );
    expect(error).property('cause', cause);
    expect(load.args).deep.eq([['typescript/sync'], ['typescript/fs']]);
  });
});
