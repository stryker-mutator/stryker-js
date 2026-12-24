import { expect } from 'chai';
import sinon from 'sinon';
import ts from 'typescript';

import { ScriptFile } from '../../../src/fs/script-file.js';

describe('fs', () => {
  describe(ScriptFile.name, () => {
    beforeEach(() => {
      sinon.useFakeTimers();
    });
    describe('constructor', () => {
      it('should reflect content, name and modified date', () => {
        const modifiedTime = new Date(2010, 1, 1, 2, 3, 4, 4);
        const sut = new ScriptFile('foo()', 'foo.js', modifiedTime);
        expect(sut.fileName).eq('foo.js');
        expect(sut.content).eq('foo()');
        expect(sut.modifiedTime).eq(modifiedTime);
      });

      it('should default modifiedDate to now', () => {
        const now = new Date(2010, 1, 2, 3, 4, 5, 6);
        sinon.clock.setSystemTime(now);
        const sut = new ScriptFile('', '');
        expect(sut.modifiedTime.valueOf()).eq(
          new Date(2010, 1, 2, 3, 4, 5, 6).valueOf(),
        );
      });
    });

    describe(ScriptFile.prototype.watch.name, () => {
      it('should notify all watchers and close them independently', () => {
        const sut = new ScriptFile('foo()', 'foo.js');
        const first = sinon.stub();
        const second = sinon.stub();
        const firstRegistration = sut.watch(first);
        const secondRegistration = sut.watch(second);

        sut.write('bar()');
        expect(first).calledOnceWith('foo.js', ts.FileWatcherEventKind.Changed);
        expect(second).calledOnceWith(
          'foo.js',
          ts.FileWatcherEventKind.Changed,
        );

        firstRegistration.close();
        sut.write('baz()');
        expect(first).calledOnce;
        expect(second).calledTwice;

        secondRegistration.close();
        sut.write('qux()');
        expect(second).calledTwice;
      });
    });

    describe(ScriptFile.prototype.mutate.name, () => {
      let sut: ScriptFile;
      let watcher: sinon.SinonStub;
      let registration: ts.FileWatcher;
      beforeEach(() => {
        sut = new ScriptFile(
          'add(a, b) { return a + b };',
          'add.js',
          new Date(2010, 1, 1),
        );
        watcher = sinon.stub();
        registration = sut.watch(watcher);
      });

      it('should throw when no watcher is registered', () => {
        registration.close();
        expect(() =>
          sut.mutate({
            location: {
              start: { line: 0, column: 21 },
              end: { line: 0, column: 22 },
            },
            replacement: '-',
          }),
        ).throws(
          'Tried to check file "add.js" (which is part of your typescript project), but no watcher is registered for it. Changes would go unnoticed. This probably means that you need to expand the files that are included in your project',
        );
      });

      it('should mutate the current content', () => {
        sut.mutate({
          location: {
            start: { line: 0, column: 21 },
            end: { line: 0, column: 22 },
          },
          replacement: '-',
        });
        expect(sut.content).eq('add(a, b) { return a - b };');
      });

      it('should update the modified date', () => {
        // Arrange
        const now = new Date(2015, 1, 2, 3, 4, 5, 6);
        sinon.clock.setSystemTime(now);

        // Act
        sut.mutate({
          location: {
            start: { line: 0, column: 1 },
            end: { line: 0, column: 2 },
          },
          replacement: '',
        });

        // Assert
        expect(sut.modifiedTime).deep.eq(now);
      });

      it('should notify the file system watcher', () => {
        sut.mutate({
          location: {
            start: { line: 0, column: 1 },
            end: { line: 0, column: 2 },
          },
          replacement: '',
        });
        expect(watcher).calledWith('add.js', ts.FileWatcherEventKind.Changed);
      });
    });

    describe(ScriptFile.prototype.resetMutant.name, () => {
      let sut: ScriptFile;
      let watcher: sinon.SinonStub;
      let registration: ts.FileWatcher;

      beforeEach(() => {
        sut = new ScriptFile(
          'add(a, b) { return a + b };',
          'add.js',
          new Date(2010, 1, 1),
        );
        watcher = sinon.stub();
        registration = sut.watch(watcher);
      });

      it('should reset the content after a mutation', () => {
        sut.mutate({
          replacement: 'replaces',
          location: {
            start: { line: 0, column: 1 },
            end: { line: 0, column: sut.content.length },
          },
        });
        sut.resetMutant();
        expect(sut.content).eq('add(a, b) { return a + b };');
      });

      it('should throw when no watcher is registered', () => {
        registration.close();
        expect(() => sut.resetMutant()).throws(
          'ried to check file "add.js" (which is part of your typescript project), but no watcher is registered for it. Changes would go unnoticed. This probably means that you need to expand the files that are included in your project',
        );
      });

      it('should reset the content after two mutations', () => {
        sut.mutate({
          replacement: 'replaces',
          location: {
            start: { line: 0, column: 1 },
            end: { line: 0, column: sut.content.length },
          },
        });
        sut.mutate({
          replacement: 'replaced a second time',
          location: {
            start: { line: 0, column: 1 },
            end: { line: 0, column: sut.content.length },
          },
        });
        sut.resetMutant();
        expect(sut.content).eq('add(a, b) { return a + b };');
      });

      it('should notify the file system watcher', () => {
        sut.resetMutant();
        expect(watcher).calledWith('add.js', ts.FileWatcherEventKind.Changed);
      });

      it('should update the modified date', () => {
        // Arrange
        const now = new Date(2015, 1, 2, 3, 4, 5, 6);
        sinon.clock.setSystemTime(now);

        // Act
        sut.resetMutant();

        // Assert
        expect(sut.modifiedTime).deep.eq(now);
      });
    });

    describe(ScriptFile.prototype.write.name, () => {
      let sut: ScriptFile;
      let watcher: sinon.SinonStub;

      beforeEach(() => {
        sut = new ScriptFile(
          'add(a, b) { return a + b };',
          'add.js',
          new Date(2010, 1, 1),
        );
      });

      it('should write to the content', () => {
        sut.write('overridden');
        expect(sut.content).eq('overridden');
      });

      it('should inform the fs watcher', () => {
        watcher = sinon.stub();
        sut.watch(watcher);
        sut.write('overridden');
        expect(watcher).calledWith('add.js', ts.FileWatcherEventKind.Changed);
      });

      it('should update the modified date', () => {
        // Arrange
        const now = new Date(2015, 1, 2, 3, 4, 5, 6);
        sinon.clock.setSystemTime(now);

        // Act
        sut.write('overridden');

        // Assert
        expect(sut.modifiedTime).deep.eq(now);
      });
    });
  });
});
