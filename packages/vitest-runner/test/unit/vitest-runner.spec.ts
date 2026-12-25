import sinon from 'sinon';
import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import {
  assertions,
  factory,
  testInjector,
} from '@stryker-mutator/test-helpers';
import {
  CompleteDryRunResult,
  DryRunStatus,
  MutantRunStatus,
  TestRunnerCapabilities,
} from '@stryker-mutator/api/test-runner';
import { TestSequencer, TestSpecification, Vitest } from 'vitest/node';
import { normalizeFileName } from '@stryker-mutator/util';

import { VitestTestRunner } from '../../src/vitest-test-runner.js';
import { VitestRunnerOptionsWithStrykerOptions } from '../../src/vitest-runner-options-with-stryker-options.js';
import { vitestWrapper } from '../../src/vitest-wrapper.js';
import {
  createSuite,
  createVitestFile,
  createVitestMock,
  createVitestRunnerOptions,
  createVitestTest,
} from '../util/factories.js';
import { VITEST_ERROR_CODES } from '../../src/vitest-helpers.js';

describe(VitestTestRunner.name, () => {
  let sut: VitestTestRunner;
  let createVitestStub: sinon.SinonStubbedMember<
    typeof vitestWrapper.createVitest
  >;
  let options: VitestRunnerOptionsWithStrykerOptions;
  let vitestStub: sinon.SinonStubbedInstance<Vitest>;

  beforeEach(() => {
    sut = testInjector.injector
      .provideValue('globalNamespace', '__stryker2__' as const)
      .injectClass(VitestTestRunner);
    createVitestStub = sinon.stub(vitestWrapper, 'createVitest');
    options = testInjector.options as VitestRunnerOptionsWithStrykerOptions;
    options.vitest = createVitestRunnerOptions();
    vitestStub = createVitestMock();
    createVitestStub.resolves(vitestStub);
    sinon.stub(fs.promises, 'copyFile').resolves();
    sinon.stub(fs.promises, 'rm').resolves();
  });

  it('should not have reload capabilities', () => {
    // The files under test are cached between runs
    const expectedCapabilities: TestRunnerCapabilities = {
      reloadEnvironment: true,
    };
    expect(sut.capabilities()).deep.eq(expectedCapabilities);
  });

  describe(VitestTestRunner.prototype.dispose.name, () => {
    it('should not throw when not initialized', async () => {
      await expect(sut.dispose()).not.rejected;
    });
  });

  describe(VitestTestRunner.prototype.init.name, () => {
    const assertCommonVitestOptions = () => {
      sinon.assert.calledOnce(createVitestStub);
      expect(createVitestStub.firstCall.args[0]).to.equal('test');
      const vitestOptions = createVitestStub.firstCall.args[1];
      expect(vitestOptions).deep.include({
        config: undefined,
        coverage: { enabled: false },
        includeTaskLocation: true,
        maxConcurrency: 1,
        watch: false,
        dir: undefined,
        bail: 1,
      });
      expect(vitestOptions.onConsoleLog).to.be.a('function');
      return vitestOptions;
    };

    it('should initialize the vitest environment for vitest <1.0.0', async () => {
      sinon.replace(vitestWrapper, 'version', '0.9.0');
      await sut.init();
      const vitestOptions = assertCommonVitestOptions();
      expect(vitestOptions).deep.include({
        threads: true,
        maxThreads: 1,
        minThreads: 1,
      });
    });

    it('should initialize the vitest environment for vitest >=1.0.0 <4.1.0', async () => {
      sinon.replace(vitestWrapper, 'version', '2.0.0');
      await sut.init();
      const vitestOptions = assertCommonVitestOptions();
      expect(vitestOptions).deep.include({
        pool: 'threads',
        poolOptions: {
          threads: {
            maxThreads: 1,
            minThreads: 1,
          },
        },
      });
    });

    it('should initialize the vitest environment for vitest >=4.1.0', async () => {
      sinon.replace(vitestWrapper, 'version', '4.1.0');
      await sut.init();
      const vitestOptions = assertCommonVitestOptions();
      expect(vitestOptions).deep.include({
        pool: 'threads',
        maxWorkers: 1,
      });
    });

    const vitestVersions = [
      {
        version: '4.0.0',
        separator: ' ',
      },
      {
        version: '4.1.12',
        separator: ' ',
      },
      {
        version: '4.1.12-beta',
        separator: ' ',
      },
      {
        version: '5.0.0',
        separator: ' > ',
      },
      {
        version: '5.0.1',
        separator: ' > ',
      },
      {
        version: '5.0.0-prerelease',
        separator: ' > ',
      },
    ];

    vitestVersions.forEach(({ version, separator }) => {
      it(`should provide the \`${separator}\` test name separator for vitest ${version}`, async () => {
        sinon.replace(vitestWrapper, 'version', version);

        await sut.init();

        sinon.assert.calledWithExactly(
          vitestStub.provide as sinon.SinonStub,
          'testNameSeparator',
          separator,
        );
      });
    });

    vitestVersions.forEach(({ version, separator }) => {
      it(`should report test ids using the \`${separator}\` separator for vitest ${version}`, async () => {
        // Arrange
        sinon.replace(vitestWrapper, 'version', version);

        const suite = createSuite({ name: 'suite' });
        const test = createVitestTest({
          name: 'test1',
          suite,
          result: { state: 'pass', duration: 1 },
        });

        suite.tasks = [test];

        const file = createVitestFile({
          filepath: 'file.spec.js',
          tasks: [suite],
        });

        vitestStub.state.getFiles = () => [file];
        await sut.init();

        // Act
        const actual = await sut.dryRun(
          factory.dryRunOptions({ files: ['file.js'] }),
        );

        // Assert
        expect(actual).deep.include({
          status: DryRunStatus.Complete,
        });

        expect(
          (actual as CompleteDryRunResult).tests.map(({ id }) => id),
        ).deep.equal([`file.spec.js#suite${separator}test1`]);
      });
    });

    it('should initialize the vitest environment for a prerelease version beyond 4.1.0', async () => {
      sinon.replace(vitestWrapper, 'version', '5.0.0-beta.1');
      await sut.init();
      const vitestOptions = assertCommonVitestOptions();
      expect(vitestOptions).deep.include({
        pool: 'threads',
        maxWorkers: 1,
      });
    });

    it('should set the NODE_ENV environment variable', async () => {
      delete process.env.NODE_ENV;

      await sut.init();

      expect(process.env.NODE_ENV).to.equal('test');
    });
    it('should set the VITEST environment variable', async () => {
      delete process.env.VITEST;

      await sut.init();

      expect(process.env.VITEST).to.equal('1');
    });
  });

  describe(VitestTestRunner.prototype.mutantRun.name, () => {
    beforeEach(async () => {
      await sut.init();
    });

    it('should return survived when no tests fail', async () => {
      const result = await sut.mutantRun(factory.mutantRunOptions());
      expect(result.status).to.equal(MutantRunStatus.Survived);
    });

    it('should provide the active mutant to vitest context', async () => {
      const options = factory.mutantRunOptions({
        activeMutant: factory.mutant({ id: '42' }),
      });
      await sut.mutantRun(options);
      sinon.assert.calledWith(
        vitestStub.provide as sinon.SinonStub,
        'activeMutant',
        '42',
      );
      sinon.assert.calledWith(
        vitestStub.provide as sinon.SinonStub,
        'mode',
        'mutant',
      );
    });
  });

  describe('test file order', () => {
    let sequencer: TestSequencer;
    const createSpecifications = (...fileNames: string[]) =>
      fileNames.map(
        (fileName) =>
          ({
            moduleId: normalizeFileName(path.resolve(fileName)),
          }) as TestSpecification,
      );

    beforeEach(async () => {
      await sut.init();
      sequencer = new vitestStub.config.sequence.sequencer(vitestStub);
    });

    it('should follow the test filter in a mutant run', async () => {
      const [a, b, c] = createSpecifications(
        'a.spec.js',
        'b.spec.js',
        'c.spec.js',
      );
      await sut.mutantRun(
        factory.mutantRunOptions({
          testFilter: [
            'c.spec.js#1',
            'a.spec.js#2',
            'c.spec.js#3',
            'b.spec.js#4',
          ],
        }),
      );

      expect(await sequencer.sort([a, b, c])).deep.eq([c, a, b]);
    });

    it('should run files that are not in the test filter last', async () => {
      const [a, b, c] = createSpecifications(
        'nested/b.spec.js',
        'b.spec.js',
        'c.spec.js',
      );
      await sut.mutantRun(
        factory.mutantRunOptions({ testFilter: ['b.spec.js#1'] }),
      );

      expect(await sequencer.sort([a, b, c])).deep.eq([b, c, a]);
    });

    it('should use the order of the configured sequencer when there is no test filter', async () => {
      const [a, b, c] = createSpecifications(
        'a.spec.js',
        'b.spec.js',
        'c.spec.js',
      );
      await sut.mutantRun(
        factory.mutantRunOptions({ testFilter: ['b.spec.js#1'] }),
      );
      await sut.dryRun(factory.dryRunOptions());

      expect(await sequencer.sort([a, b, c])).deep.eq([c, b, a]);
    });

    describe('with projects', () => {
      const createProject = (config: object = {}) =>
        ({
          config: { browser: { enabled: false }, ...config },
        }) as TestSpecification['project'];

      const actSort = async (config: {
        maxWorkers?: number;
        browser?: { enabled: boolean };
      }) => {
        const project = createProject(config);
        const files = createSpecifications('a.spec.js', 'b.spec.js').map(
          (specification) =>
            ({
              ...specification,
              pool: 'threads',
              project,
            }) as TestSpecification,
        );
        await sut.mutantRun(
          factory.mutantRunOptions({
            testFilter: ['a.spec.js#1', 'b.spec.js#1'],
          }),
        );
        const sorted = await sequencer.sort(files);
        return sorted.map((file) => files.indexOf(file));
      };

      it('should follow the test filter in a project with one worker', async () => {
        expect(await actSort({ maxWorkers: 1 })).deep.eq([0, 1]);
      });

      it('should use the order of the configured sequencer in a project with more than one worker', async () => {
        expect(await actSort({ maxWorkers: 2 })).deep.eq([1, 0]);
      });

      it('should use the number of workers of the root config when the project has none', async () => {
        expect(await actSort({})).deep.eq([0, 1]);

        vitestStub.config.maxWorkers = 2;
        expect(await actSort({})).deep.eq([1, 0]);
      });

      it('should use the order of the configured sequencer in a browser project without a number of workers', async () => {
        expect(await actSort({ browser: { enabled: true } })).deep.eq([1, 0]);
        expect(
          await actSort({ browser: { enabled: true }, maxWorkers: 1 }),
        ).deep.eq([0, 1]);
      });

      it('should only sort neighboring files of the same project', async () => {
        const files = createSpecifications(
          'a.spec.js',
          'b.spec.js',
          'c.spec.js',
          'd.spec.js',
        );
        const [first, second] = [createProject(), createProject()];
        const [a, b, c, d] = files.map(
          (file, i) =>
            ({ ...file, project: i < 2 ? first : second }) as TestSpecification,
        );
        await sut.mutantRun(
          factory.mutantRunOptions({
            testFilter: [
              'a.spec.js#1',
              'c.spec.js#1',
              'b.spec.js#1',
              'd.spec.js#1',
            ],
          }),
        );

        expect(await sequencer.sort([a, b, c, d])).deep.eq([c, d, a, b]);
      });

      describe('with vitest < 4', () => {
        const setPoolOptions = (poolOptions: object) =>
          Object.assign(vitestStub.config, { poolOptions });

        beforeEach(() => {
          sinon.stub(vitestWrapper, 'version').value('3.2.4');
        });

        it('should follow the test filter when the pool has one worker, whatever `maxWorkers` is', async () => {
          setPoolOptions({ threads: { maxThreads: 1 } });
          vitestStub.config.maxWorkers = 2;

          expect(await actSort({ maxWorkers: 2 })).deep.eq([0, 1]);
        });

        it('should use the order of the configured sequencer when the pool has more than one worker', async () => {
          setPoolOptions({ threads: { maxThreads: 2 } });

          expect(await actSort({ maxWorkers: 1 })).deep.eq([1, 0]);
        });

        it('should follow the test filter when the pool has no limit and the root config has one worker', async () => {
          setPoolOptions({ forks: { maxForks: 1 } });
          vitestStub.config.maxWorkers = 1;

          expect(await actSort({ maxWorkers: 2 })).deep.eq([0, 1]);
        });

        it('should use the order of the configured sequencer when only another pool has a limit', async () => {
          setPoolOptions({ forks: { maxForks: 1 } });

          expect(await actSort({ maxWorkers: 1 })).deep.eq([1, 0]);
        });
      });
    });

    it('should use the order of the configured sequencer when vitest does not provide a module id', async () => {
      const files = [{}, {}] as TestSpecification[];
      await sut.mutantRun(
        factory.mutantRunOptions({ testFilter: ['b.spec.js#1'] }),
      );

      const [first, second] = await sequencer.sort(files);
      expect(first).eq(files[1]);
      expect(second).eq(files[0]);
    });

    it('should shard with the configured sequencer', async () => {
      const [a, b] = createSpecifications('a.spec.js', 'b.spec.js');

      expect(await sequencer.shard([a, b])).deep.eq([b]);
    });
  });

  describe('test collection failures', () => {
    beforeEach(async () => {
      await sut.init();
    });

    it('should report a failed file even when it collected no tests and other files passed', async () => {
      sinon.stub(vitestStub.state, 'getFiles').returns([
        createVitestFile({
          filepath: 'broken.spec.ts',
          result: {
            state: 'fail',
            errors: [{ message: 'Cannot initialize module' }],
          },
        }),
        createVitestFile({
          filepath: 'passing.spec.ts',
          result: { state: 'pass' },
          tasks: [createVitestTest({ result: { state: 'pass' } })],
        }),
      ]);

      const result = await sut.dryRun(factory.dryRunOptions());

      assertions.expectErrored(result);
      expect(result.errorMessage).contains('broken.spec.ts');
      expect(result.errorMessage).contains('Cannot initialize module');
    });

    it('should not report a mutant as survived when a file failed to collect tests', async () => {
      sinon.stub(vitestStub.state, 'getFiles').returns([
        createVitestFile({
          result: { state: 'fail', errors: [{ message: 'Collection failed' }] },
        }),
      ]);

      const result = await sut.mutantRun(factory.mutantRunOptions());

      assertions.expectErrored(result);
      expect(result.errorMessage).contains('Collection failed');
    });

    it('should include errors from all failed files and unhandled errors', async () => {
      sinon.stub(vitestStub.state, 'getFiles').returns([
        createVitestFile({
          filepath: 'first.spec.ts',
          result: {
            state: 'fail',
            errors: [
              { message: 'First collection error' },
              { message: 'Second collection error' },
            ],
          },
        }),
        createVitestFile({
          filepath: 'second.spec.ts',
          result: {
            state: 'fail',
            errors: [{ message: 'Another collection error' }],
          },
        }),
      ]);
      vitestStub.state.errorsSet.add(new Error('Unhandled error'));

      const result = await sut.dryRun(factory.dryRunOptions());

      assertions.expectErrored(result);
      for (const message of [
        'first.spec.ts',
        'second.spec.ts',
        'First collection error',
        'Second collection error',
        'Another collection error',
        'Unhandled error',
      ]) {
        expect(result.errorMessage).contains(message);
      }
    });

    it('should report a failed file even when no error details are available', async () => {
      sinon.stub(vitestStub.state, 'getFiles').returns([
        createVitestFile({
          filepath: 'broken.spec.ts',
          result: { state: 'fail' },
        }),
      ]);

      const result = await sut.dryRun(factory.dryRunOptions());

      assertions.expectErrored(result);
      expect(result.errorMessage).contains('broken.spec.ts');
      expect(result.errorMessage).contains(
        'StrykerJS: Test file execution failed',
      );
    });

    for (const state of [undefined, 'skip', 'pass'] as const) {
      it(`should not treat an empty file with state ${state} as a collection failure`, async () => {
        sinon
          .stub(vitestStub.state, 'getFiles')
          .returns([
            createVitestFile({ result: state ? { state } : undefined }),
          ]);

        const result = await sut.mutantRun(factory.mutantRunOptions());

        assertions.expectSurvived(result);
        expect(result.nrOfTests).eq(0);
      });
    }

    it('should preserve a killed result when an individual test failed', async () => {
      sinon.stub(vitestStub.state, 'getFiles').returns([
        createVitestFile({
          result: { state: 'fail', errors: [{ message: 'Collection failed' }] },
        }),
        createVitestFile({
          result: { state: 'fail' },
          tasks: [
            createVitestTest({
              result: {
                state: 'fail',
                errors: [{ message: 'Assertion failed' }],
              },
            }),
          ],
        }),
      ]);
      vitestStub.state.errorsSet.add(new Error('Unhandled error'));

      const result = await sut.mutantRun(factory.mutantRunOptions());

      assertions.expectKilled(result);
      expect(result.failureMessage).eq('Assertion failed');
      expect(result.nrOfTests).eq(1);
    });
  });

  describe(VitestTestRunner.prototype.dryRun.name, () => {
    beforeEach(async () => {
      await sut.init();
    });

    it('should set related to the mutated files', async () => {
      // Arrange
      vitestStub.config.related = undefined;

      // Act
      await sut.dryRun(
        factory.dryRunOptions({ files: ['src/file.js', 'src/file2.js'] }),
      );

      // Assert
      expect(vitestStub.config.related).deep.equal([
        'src/file.js',
        'src/file2.js',
      ]);
    });

    it('should normalize file paths of related files', async () => {
      // Arrange
      vitestStub.config.related = undefined;

      // Act
      await sut.dryRun(
        factory.dryRunOptions({ files: ['src\\file.js', 'src\\file2.js'] }),
      );

      // Assert
      expect(vitestStub.config.related).deep.equal([
        'src/file.js',
        'src/file2.js',
      ]);
    });

    it('should disable related when `vitest.related` is false', async () => {
      // Arrange
      options.vitest.related = false;
      vitestStub.config.related = ['some', 'file'];

      // Act
      await sut.dryRun(
        factory.dryRunOptions({ files: ['src/file.js', 'src/file2.js'] }),
      );

      // Assert
      expect(vitestStub.config.related).undefined;
    });

    it('should log a warning when `related` is enabled and no files could be found', async () => {
      // Arrange
      const actualError = new Error() as Error & { code: string };
      actualError.code = VITEST_ERROR_CODES.FILES_NOT_FOUND;
      vitestStub.start.rejects(actualError);

      // Act
      await sut.dryRun(factory.dryRunOptions({ files: ['file.js'] }));

      // Assert
      sinon.assert.calledWith(
        testInjector.logger.warn,
        'Vitest failed to find test files related to mutated files. Either disable `vitest.related` or import your source files directly from your test files. See https://stryker-mutator.io/docs/stryker-js/troubleshooting/#vitest-failed-to-find-test-files-related-to-mutated-files',
      );
    });

    it('should not log a warning when `related` is disabled and no files could be found', async () => {
      // Arrange
      const actualError = new Error() as Error & { code: string };
      actualError.code = VITEST_ERROR_CODES.FILES_NOT_FOUND;
      vitestStub.start.rejects(actualError);
      options.vitest.related = false;

      // Act
      await sut.dryRun(factory.dryRunOptions({ files: ['file.js'] }));

      // Assert
      sinon.assert.notCalled(testInjector.logger.warn);
    });
  });
});
