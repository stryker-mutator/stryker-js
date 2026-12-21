import sinon from 'sinon';
import { version } from '@typescript/native';
import * as sync from '@typescript/native/sync';
import * as fs from '@typescript/native/fs';

import { typescriptModule } from '../../../src/typescript-module.js';

// The workspace builds against the classic API. Supply the real native API
// from the test dependency at the same boundary as a direct TS 7 installation.
export function useNativeCompiler(): void {
  sinon.stub(typescriptModule, 'version').value(version);
  const load = sinon.stub(typescriptModule, 'importModule');
  load.withArgs('typescript/sync').resolves(sync);
  load.withArgs('typescript/fs').resolves(fs);
}
