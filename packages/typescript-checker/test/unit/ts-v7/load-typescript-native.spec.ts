import fs from 'fs';
import path from 'path';

import { expect } from 'chai';

import { TypescriptModule } from '../../../src/typescript-module.js';

describe(TypescriptModule.name, () => {
  it('should report an unknown package without falling back to typescript', () => {
    const load = () => new TypescriptModule('missing-typescript-package');
    expect(load)
      .to.throw('Could not load "missing-typescript-package/package.json"')
      .with.nested.property('cause.code', 'MODULE_NOT_FOUND');
  });

  for (const entry of ['sync', 'fs']) {
    it(`should not borrow a missing /${entry} entry point from the parent project`, async () => {
      const cwd = process.cwd();
      const project = fs.mkdtempSync(path.resolve('testResources', 'module-'));
      try {
        // The parent has a complete @typescript/native. This project does not.
        const dir = path.join(project, 'node_modules', '@typescript', 'native');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'package.json'), '{"version":"7.1.2"}');
        if (entry === 'fs') {
          fs.writeFileSync(path.join(dir, 'sync.js'), '');
        }
        process.chdir(project);
        const compiler = new TypescriptModule('@typescript/native');
        const error = await compiler
          .loadNative()
          .catch((reason: unknown) => reason);
        expect(error).instanceOf(Error);
        expect(error)
          .property('message')
          .that.includes(`Could not load "@typescript/native/${entry}"`);
        expect(error).property('cause').instanceOf(Error);
      } finally {
        process.chdir(cwd);
        fs.rmSync(project, { recursive: true });
      }
    });
  }
});
