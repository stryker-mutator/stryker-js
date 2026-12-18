import { expect } from 'chai';
import sinon from 'sinon';

import {
  loadTypescriptNative,
  nativeModuleLoader,
} from '../../../src/ts-native/load-typescript-native.js';

describe(loadTypescriptNative.name, () => {
  it('should use the public entry points without requiring an alias for a direct install', async () => {
    const load = sinon.stub(nativeModuleLoader, 'importModule').resolves({});
    await loadTypescriptNative('7.1.2');
    expect(load.args).deep.eq([['typescript/sync'], ['typescript/fs']]);
  });

  it('should load the installed alias alongside classic TypeScript', async () => {
    const load = sinon.spy(nativeModuleLoader, 'importModule');
    const compiler = await loadTypescriptNative();
    expect(compiler.sync.API).to.be.a('function');
    expect(compiler.createFileSystemLayer).to.be.a('function');
    expect(load.args).deep.eq([
      ['@typescript/native'],
      ['@typescript/native/sync'],
      ['@typescript/native/fs'],
    ]);
  });

  it('should reject an older direct version before loading any compiler modules', async () => {
    const load = sinon.stub(nativeModuleLoader, 'importModule').resolves({});
    await expect(loadTypescriptNative('7.0.2')).rejectedWith(
      'Found typescript@7.0.2',
    );
    expect(load).not.called;
  });

  it('should reject an older alias before loading any compiler API', async () => {
    const load = sinon
      .stub(nativeModuleLoader, 'importModule')
      .resolves({ version: '7.0.2' });
    await expect(loadTypescriptNative()).rejectedWith(
      'Found @typescript/native@7.0.2',
    );
    expect(load.args).deep.eq([['@typescript/native']]);
  });

  it('should reject a future major outside the native peer range', async () => {
    const load = sinon.stub(nativeModuleLoader, 'importModule').resolves({});
    await expect(loadTypescriptNative('8.0.0')).rejectedWith(
      'Found typescript@8.0.0',
    );
    expect(load).not.called;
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
