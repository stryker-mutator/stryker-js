import fs from 'fs';
import path from 'path';

import { expect } from 'chai';

import { TypescriptModule } from '../../src/typescript-module.js';

describe(TypescriptModule.name, () => {
  let project: string | undefined;

  afterEach(() => {
    if (project) {
      fs.rmSync(project, { recursive: true });
      project = undefined;
    }
  });

  /** Creates a project directory with a fake package in its node_modules. */
  function createProject(
    packageName: string,
    files: Record<string, string>,
  ): string {
    project = fs.mkdtempSync(path.resolve('testResources', 'module-'));
    const dir = path.join(project, 'node_modules', ...packageName.split('/'));
    fs.mkdirSync(dir, { recursive: true });
    for (const [fileName, content] of Object.entries(files)) {
      fs.writeFileSync(path.join(dir, fileName), content);
    }
    return path.join(project, 'tsconfig.json');
  }

  it('should report an unknown package without falling back to typescript', () => {
    const load = () =>
      new TypescriptModule(
        'missing-typescript-package',
        path.resolve('tsconfig.json'),
      );
    expect(load)
      .to.throw('Could not load "missing-typescript-package/package.json"')
      .with.nested.property('cause.code', 'MODULE_NOT_FOUND');
  });

  it('should resolve the package from the directory of the tsconfig file instead of the cwd', () => {
    // Only the project of the tsconfig file has this package, the cwd does not.
    const tsconfigFile = createProject('fake-typescript', {
      'package.json': '{"version":"6.0.3","main":"index.js"}',
      'index.js': 'module.exports = { version: "6.0.3", fake: true };',
    });
    const compiler = new TypescriptModule('fake-typescript', tsconfigFile);
    expect(compiler.kind).eq('classic');
    expect(compiler.loadClassic()).property('fake', true);
  });

  for (const entry of ['sync', 'fs']) {
    it(`should not borrow a missing /${entry} entry point from the parent project`, async () => {
      // The parent has a complete @typescript/native. This project does not.
      const files: Record<string, string> = {
        'package.json': '{"version":"7.1.2"}',
      };
      if (entry === 'fs') {
        files['sync.js'] = '';
      }
      const tsconfigFile = createProject('@typescript/native', files);
      const compiler = new TypescriptModule('@typescript/native', tsconfigFile);
      const error = await compiler
        .loadNative()
        .catch((reason: unknown) => reason);
      expect(error).instanceOf(Error);
      expect(error)
        .property('message')
        .that.includes(`Could not load "@typescript/native/${entry}"`);
      expect(error).property('cause').instanceOf(Error);
    });
  }
});
