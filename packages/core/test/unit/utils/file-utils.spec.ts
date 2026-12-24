import path from 'path';
import fs from 'fs';

import { expect } from 'chai';
import sinon from 'sinon';

import { fileUtils } from '../../../src/utils/file-utils.js';

function wrapDirs(dirs: string[]) {
  return dirs.map((d) => ({
    name: d,
    isDirectory: () => true,
    isSymbolicLink: () => false,
  }));
}

function wrapEntry(
  name: string,
  { isDirectory = false, isSymbolicLink = false } = {},
) {
  return {
    name,
    isDirectory: () => isDirectory,
    isSymbolicLink: () => isSymbolicLink,
  };
}

describe('fileUtils', () => {
  let readdirStub: sinon.SinonStub;
  let statStub: sinon.SinonStub;

  beforeEach(() => {
    sinon.stub(fs.promises, 'writeFile');
    sinon.stub(fs.promises, 'symlink');
    sinon.stub(fs.promises, 'mkdir');
    readdirStub = sinon.stub(fs.promises, 'readdir');
    statStub = sinon.stub(fs.promises, 'stat');
  });

  describe('symlinkJunction', () => {
    it('should call fs.symlink', async () => {
      await fileUtils.symlinkJunction('a', 'b');
      expect(fs.promises.symlink).calledWith('a', 'b', 'junction');
    });
    it("should create the dir if it doesn't exist", async () => {
      await fileUtils.symlinkJunction('a', path.resolve('b', 'c'));
      expect(fs.promises.mkdir).calledWith(path.resolve('b'), {
        recursive: true,
      });
    });
  });

  describe('findNodeModulesList', () => {
    it('should return node_modules array located in `basePath`', async () => {
      const basePath = path.resolve('a', 'b', 'c');
      const expectedNodeModules = path.join('node_modules');
      readdirStub.resolves(wrapDirs(['node_modules']));
      const actual = await fileUtils.findNodeModulesList(basePath);
      expect(actual[0]).eq(expectedNodeModules);
    });

    it('should return node_modules array in subDirectory of `basePath`', async () => {
      const basePath = path.resolve('.');
      const expectedNodeModulesList = [
        path.join('a', 'b', 'node_modules'),
        path.join('a', 'b', 'c', 'node_modules'),
      ];
      readdirStub.withArgs(path.resolve(basePath)).resolves(wrapDirs(['a']));
      readdirStub
        .withArgs(path.resolve(basePath, 'a'))
        .resolves(wrapDirs(['b']));
      readdirStub
        .withArgs(path.resolve(basePath, 'a', 'b'))
        .resolves(wrapDirs(['c', 'node_modules']));
      readdirStub
        .withArgs(path.resolve(basePath, 'a', 'b', 'c'))
        .resolves(wrapDirs(['node_modules']));
      const actual = await fileUtils.findNodeModulesList(basePath);
      expect(actual).deep.eq(expectedNodeModulesList);
    });

    it('should return empty array if no node_modules exist in basePath or parent directories', async () => {
      const basePath = path.resolve('a', 'b', 'c');
      readdirStub.resolves([]);
      const actual = await fileUtils.findNodeModulesList(basePath);
      expect(actual.length).eq(0);
    });

    it('should ignore regular files including a regular file named node_modules', async () => {
      const basePath = path.resolve('a', 'b', 'c');
      readdirStub.resolves([wrapEntry('index.js'), wrapEntry('node_modules')]);
      const actual = await fileUtils.findNodeModulesList(basePath);
      expect(actual).deep.eq([]);
      expect(statStub).not.called;
    });

    it('should return symlinked node_modules when its target is a directory', async () => {
      const basePath = path.resolve('a', 'b', 'c');
      readdirStub.resolves([
        wrapEntry('node_modules', { isSymbolicLink: true }),
      ]);
      statStub
        .withArgs(path.join(basePath, 'node_modules'))
        .resolves({ isDirectory: () => true });
      const actual = await fileUtils.findNodeModulesList(basePath);
      expect(actual).deep.eq(['node_modules']);
    });

    it('should return symlinked node_modules in a subdirectory when its target is a directory', async () => {
      const basePath = path.resolve('project');
      readdirStub.withArgs(basePath).resolves(wrapDirs(['packages']));
      readdirStub
        .withArgs(path.join(basePath, 'packages'))
        .resolves(wrapDirs(['a']));
      readdirStub
        .withArgs(path.join(basePath, 'packages', 'a'))
        .resolves([wrapEntry('node_modules', { isSymbolicLink: true })]);
      statStub
        .withArgs(path.join(basePath, 'packages', 'a', 'node_modules'))
        .resolves({ isDirectory: () => true });
      const actual = await fileUtils.findNodeModulesList(basePath);
      expect(actual).deep.eq([path.join('packages', 'a', 'node_modules')]);
    });

    it('should ignore symlinked node_modules when its target is not a directory', async () => {
      const basePath = path.resolve('a', 'b', 'c');
      readdirStub.resolves([
        wrapEntry('node_modules', { isSymbolicLink: true }),
      ]);
      statStub
        .withArgs(path.join(basePath, 'node_modules'))
        .resolves({ isDirectory: () => false });
      const actual = await fileUtils.findNodeModulesList(basePath);
      expect(actual).deep.eq([]);
    });

    it('should ignore broken symlinked node_modules without throwing', async () => {
      const basePath = path.resolve('a', 'b', 'c');
      readdirStub.resolves([
        wrapEntry('node_modules', { isSymbolicLink: true }),
      ]);
      statStub
        .withArgs(path.join(basePath, 'node_modules'))
        .rejects(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }));
      const actual = await fileUtils.findNodeModulesList(basePath);
      expect(actual).deep.eq([]);
    });

    it('should not follow symlinks not named node_modules', async () => {
      const basePath = path.resolve('a', 'b', 'c');
      readdirStub
        .withArgs(basePath)
        .resolves([wrapEntry('linked-dir', { isSymbolicLink: true })]);
      const actual = await fileUtils.findNodeModulesList(basePath);
      expect(actual).deep.eq([]);
      expect(statStub).not.called;
      expect(readdirStub).calledOnce;
    });
  });
});
