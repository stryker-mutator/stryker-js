import { expect } from 'chai';
import sinon from 'sinon';

import {
  loadTypescriptNative,
  typescriptModule,
} from '../../../src/typescript-module.js';

describe(loadTypescriptNative.name, () => {
  for (const specifier of ['typescript/sync', 'typescript/fs']) {
    it(`should preserve the cause if ${specifier} cannot be imported`, async () => {
      const cause = new Error('Missing entry point');
      sinon.stub(typescriptModule, 'version').value('7.1.2');
      const load = sinon.stub(typescriptModule, 'importModule').resolves({});
      load.withArgs(specifier).rejects(cause);
      const error = await loadTypescriptNative().catch(
        (reason: unknown) => reason,
      );
      expect(error).instanceOf(Error);
      expect(error)
        .property('message')
        .that.includes(`Could not load "${specifier}" from typescript@7.1.2`);
      expect(error).property('cause', cause);
    });
  }
});
