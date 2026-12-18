import os from 'os';
import fs from 'fs';
import { syncBuiltinESMExports } from 'module';

import sinon from 'sinon';
import { testInjector } from '@stryker-mutator/test-helpers';
import { expect } from 'chai';

import { GitignoreWriter } from '../../../src/initializer/gitignore-writer.js';
import { initializerTokens } from '../../../src/initializer/index.js';

const GITIGNORE_FILE = '.gitignore';

describe(GitignoreWriter.name, () => {
  let sut: GitignoreWriter;
  let fsAppendFile: sinon.SinonStub;
  let fsExistsSync: sinon.SinonStub;
  let fsReadFile: sinon.SinonStub;
  let out: sinon.SinonStub;

  beforeEach(() => {
    out = sinon.stub();
    fsAppendFile = sinon.stub(fs.promises, 'appendFile');
    fsExistsSync = sinon.stub(fs, 'existsSync');
    fsReadFile = sinon.stub(fs.promises, 'readFile');
    syncBuiltinESMExports();
    sut = testInjector.injector
      .provideValue(initializerTokens.out, out as unknown as typeof console.log)
      .injectClass(GitignoreWriter);
  });

  describe('addStrykerTempFolder', () => {
    it('should check if the .gitignore file exists', async () => {
      // Act
      await sut.addStrykerTempFolder();

      // Assert
      expect(fsExistsSync).calledOnceWith(GITIGNORE_FILE);
    });

    describe('with existing .gitignore file', () => {
      beforeEach(() => {
        fsExistsSync.returns(true);
        fsReadFile.returns(Buffer.from('node_modules'));
      });

      it('should append the stryker gitignore configuration', async () => {
        // Act
        await sut.addStrykerTempFolder();

        // Assert
        expect(fsAppendFile).calledOnceWithExactly(
          GITIGNORE_FILE,
          `${os.EOL}# stryker temp files${os.EOL}.stryker-tmp${os.EOL}${os.EOL}# stryker reports${os.EOL}reports/${os.EOL}`,
        );
      });

      it('should only append the reports directory when the temp dir is already ignored', async () => {
        // Arrange
        fsReadFile.returns(
          Buffer.from(`node_modules${os.EOL}.stryker-tmp${os.EOL}`),
        );

        // Act
        await sut.addStrykerTempFolder();

        // Assert
        expect(fsAppendFile).calledOnceWithExactly(
          GITIGNORE_FILE,
          `${os.EOL}# stryker reports${os.EOL}reports/${os.EOL}`,
        );
      });

      it('should only append the temp dir when the reports directory is already ignored', async () => {
        // Arrange
        fsReadFile.returns(
          Buffer.from(`node_modules${os.EOL}reports${os.EOL}`),
        );

        // Act
        await sut.addStrykerTempFolder();

        // Assert
        expect(fsAppendFile).calledOnceWithExactly(
          GITIGNORE_FILE,
          `${os.EOL}# stryker temp files${os.EOL}.stryker-tmp${os.EOL}`,
        );
      });

      it('should not treat a nested reports directory as the root reports directory', async () => {
        // Arrange
        fsReadFile.returns(
          Buffer.from(`.stryker-tmp${os.EOL}test/reports/${os.EOL}`),
        );

        // Act
        await sut.addStrykerTempFolder();

        // Assert
        expect(fsAppendFile).calledOnceWithExactly(
          GITIGNORE_FILE,
          `${os.EOL}# stryker reports${os.EOL}reports/${os.EOL}`,
        );
      });

      it('should output a message to inform the user that the .gitignore file has been changed', async () => {
        // Arrange
        fsAppendFile.resolves({});

        // Act
        await sut.addStrykerTempFolder();

        // Assert
        expect(out).calledOnceWithExactly(
          'Note: Your .gitignore file has been updated to include recommended git ignore patterns for Stryker',
        );
      });

      it("should not append the stryker gitignore configuration if it's already present", async () => {
        // Arrange
        fsReadFile.returns(
          `node_modules${os.EOL}.stryker-tmp${os.EOL}reports/${os.EOL}temp`,
        );

        // Act
        await sut.addStrykerTempFolder();

        // Assert
        expect(fsAppendFile).not.called;
        expect(out).not.called;
      });

      it('should respect a root reports directory that is anchored or explicitly not ignored', async () => {
        for (const reportsEntry of ['/reports', '/reports/', '!reports/']) {
          // Arrange
          fsAppendFile.resetHistory();
          fsReadFile.returns(
            Buffer.from(`.stryker-tmp\r\n${reportsEntry}\r\n`),
          );

          // Act
          await sut.addStrykerTempFolder();

          // Assert
          expect(fsAppendFile, reportsEntry).not.called;
        }
      });
    });

    describe('without a .gitignore file', () => {
      beforeEach(() => {
        fsExistsSync.returns(false);
      });

      it('should output a message to inform the user to change their .gitignore file', async () => {
        // Act
        await sut.addStrykerTempFolder();

        // Assert
        expect(out).calledWithExactly(
          'No .gitignore file could be found. Please add the following to your .gitignore file: *.stryker-tmp, reports/',
        );
      });
    });
  });
});
