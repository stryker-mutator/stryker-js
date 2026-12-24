import os from 'os';
import path from 'path';
import { promises as fsPromises } from 'fs';

import { expect } from 'chai';
import { glob } from 'glob';

import { fileUtils } from '../../../src/utils/file-utils.js';

describe('fileUtils', () => {
  describe('moveDirectoryRecursive', () => {
    const from = path.resolve(os.tmpdir(), 'moveDirectoryRecursiveFrom');
    const to = path.resolve(os.tmpdir(), 'moveDirectoryRecursiveTo');

    afterEach(async () => {
      await Promise.all([
        fsPromises.rm(from, { recursive: true, force: true }),
        fsPromises.rm(to, { recursive: true, force: true }),
      ]);
    });

    it('should override target files', async () => {
      // Arrange
      const expectedFileNameA = path.resolve(to, 'a.js');
      const expectedFileNameB = path.resolve(to, 'b', 'b.js');
      await writeAll({
        [path.resolve(from, 'a.js')]: 'original a',
        [path.resolve(from, 'b', 'b.js')]: 'original b',
        [expectedFileNameA]: 'mutated a',
        [expectedFileNameB]: 'mutated b',
      });

      // Act
      await fileUtils.moveDirectoryRecursive(from, to);

      // Assert
      const files = await readDirRecursive(to);
      expect(files).deep.eq({
        [expectedFileNameA]: 'original a',
        [expectedFileNameB]: 'original b',
      });
    });

    it("should create dirs that don't exist", async () => {
      // Arrange
      await writeAll({
        [path.resolve(from, 'a.js')]: 'original a',
        [path.resolve(from, 'b', 'b.js')]: 'original b',
      });

      // Act
      await fileUtils.moveDirectoryRecursive(from, to);

      // Assert
      const files = await readDirRecursive(to);
      expect(files).deep.eq({
        [path.resolve(to, 'a.js')]: 'original a',
        [path.resolve(to, 'b', 'b.js')]: 'original b',
      });
    });

    it('should remove the from directory', async () => {
      // Arrange
      await writeAll({
        [path.resolve(from, 'a.js')]: 'original a',
        [path.resolve(from, 'b', 'b.js')]: 'original b',
      });

      // Act
      await fileUtils.moveDirectoryRecursive(from, to);

      // Assert
      await expect(fsPromises.access(from)).rejected;
    });
  });

  describe('findNodeModulesList', () => {
    let tempRoot: string;

    beforeEach(async () => {
      tempRoot = await fsPromises.mkdtemp(
        path.join(os.tmpdir(), 'stryker-find-node-modules-'),
      );
    });

    afterEach(async () => {
      await fsPromises.rm(tempRoot, { recursive: true, force: true });
    });

    it('should find symlinked node_modules at root and in subdirectories', async () => {
      const sharedNodeModules = path.join(tempRoot, 'shared', 'node_modules');
      const projectDir = path.join(tempRoot, 'project');
      const nestedPackageDir = path.join(projectDir, 'packages', 'a');
      await fsPromises.mkdir(sharedNodeModules, { recursive: true });
      await fsPromises.mkdir(nestedPackageDir, { recursive: true });
      await fsPromises.symlink(
        sharedNodeModules,
        path.join(projectDir, 'node_modules'),
        'junction',
      );
      await fsPromises.symlink(
        sharedNodeModules,
        path.join(nestedPackageDir, 'node_modules'),
        'junction',
      );

      const actual = await fileUtils.findNodeModulesList(projectDir);

      expect(actual).to.have.members([
        'node_modules',
        path.join('packages', 'a', 'node_modules'),
      ]);
    });

    it('should ignore broken node_modules symlinks and not traverse symlinked non-node_modules directories', async () => {
      const projectDir = path.join(tempRoot, 'project');
      await fsPromises.mkdir(projectDir, { recursive: true });
      await fsPromises.symlink(
        path.join(tempRoot, 'does-not-exist'),
        path.join(projectDir, 'node_modules'),
        'junction',
      );
      await fsPromises.symlink(
        projectDir,
        path.join(projectDir, 'self-loop'),
        'junction',
      );

      const actual = await fileUtils.findNodeModulesList(projectDir);

      expect(actual).deep.eq([]);
    });

    it('should allow symlinkJunction to link a symlinked node_modules into a sandbox', async () => {
      const sharedPkgDir = path.join(
        tempRoot,
        'shared',
        'node_modules',
        'demo-pkg',
      );
      const projectDir = path.join(tempRoot, 'project');
      const sandboxDir = path.join(projectDir, '.stryker-tmp', 'sandbox-1');
      await fsPromises.mkdir(sharedPkgDir, { recursive: true });
      await fsPromises.writeFile(
        path.join(sharedPkgDir, 'index.js'),
        'export const ok = true;\n',
      );
      await fsPromises.mkdir(sandboxDir, { recursive: true });
      await fsPromises.symlink(
        path.join(tempRoot, 'shared', 'node_modules'),
        path.join(projectDir, 'node_modules'),
        'junction',
      );

      const found = await fileUtils.findNodeModulesList(
        projectDir,
        '.stryker-tmp',
      );
      expect(found).deep.eq(['node_modules']);

      await fileUtils.symlinkJunction(
        path.join(projectDir, found[0]),
        path.join(sandboxDir, found[0]),
      );
      const content = await fsPromises.readFile(
        path.join(sandboxDir, 'node_modules', 'demo-pkg', 'index.js'),
        'utf-8',
      );
      expect(content).eq('export const ok = true;\n');
    });
  });

  async function readDirRecursive(
    dir: string,
  ): Promise<Record<string, string>> {
    const fileNames = await glob('**/*', { cwd: dir, nodir: true });
    const files = Object.fromEntries(
      await Promise.all(
        fileNames
          .sort()
          .map((fileName) => path.resolve(dir, fileName))
          .map(async (fileName) => {
            const content = await fsPromises.readFile(fileName, 'utf-8');
            return [fileName, content] as const;
          }),
      ),
    );
    return files;
  }

  async function writeAll(files: Record<string, string>): Promise<void> {
    await Promise.all(
      Object.entries(files).map(async ([fileName, fileContent]) => {
        await fsPromises.mkdir(path.dirname(fileName), { recursive: true });
        await fsPromises.writeFile(fileName, fileContent);
      }),
    );
  }
});
