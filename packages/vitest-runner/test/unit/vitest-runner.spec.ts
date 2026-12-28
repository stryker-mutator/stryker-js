import sinon from 'sinon';
import { expect } from 'chai';
import fs from 'fs';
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
import { TestProject, Vitest } from 'vitest/node';

import { VitestTestRunner } from '../../src/vitest-test-runner.js';
import { VitestRunnerOptionsWithStrykerOptions } from '../../src/vitest-runner-options-with-stryker-options.js';
import { vitestWrapper } from '../../src/vitest-wrapper.js';
import {
  createSuite,
  createVitestFile,
  createVitestMock,
  createVitestProject,
  createVitestRunnerOptions,
  createVitestTest,
} from '../util/factories.js';
import { VITEST_ERROR_CODES } from '../../src/vitest-helpers.js';
import { ReusablePool } from '../../src/reusable-pool.js';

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

  describe('with `vitest.reuseWorkers`', () => {
    let project: sinon.SinonStubbedInstance<TestProject>;

    beforeEach(() => {
      options.vitest.reuseWorkers = true;
      project = createVitestProject();
      vitestStub.projects = [project];
    });

    it('should not replace the pool when `reuseWorkers` is disabled', async () => {
      options.vitest.reuseWorkers = false;

      await sut.init();

      expect(project.config.pool).eq('threads');
      expect(project.config.poolRunner).undefined;
      sinon.assert.notCalled(testInjector.logger.warn);
    });

    (
      [
        ['threads', 'stryker-threads'],
        ['forks', 'stryker-forks'],
      ] as const
    ).forEach(([pool, reusablePool]) => {
      it(`should replace the \`${pool}\` pool with a reusable pool`, async () => {
        project.config.pool = pool;

        await sut.init();

        expect(project.config.pool).eq(reusablePool);
        expect(project.config.poolRunner).instanceOf(ReusablePool);
        expect(project.config.poolRunner?.name).eq(reusablePool);
        sinon.assert.notCalled(testInjector.logger.warn);
      });
    });

    it('should use a separate reusable pool for each project', async () => {
      const otherProject = createVitestProject();
      vitestStub.projects = [project, otherProject];

      await sut.init();

      expect(project.config.poolRunner).instanceOf(ReusablePool);
      expect(otherProject.config.poolRunner).instanceOf(ReusablePool);
      expect(project.config.poolRunner).not.eq(otherProject.config.poolRunner);
    });

    ['4.0.16', '5.0.0-beta.1'].forEach((version) => {
      it(`should reuse workers with vitest ${version}`, async () => {
        sinon.replace(vitestWrapper, 'version', version);

        await sut.init();

        expect(project.config.pool).eq('stryker-threads');
      });
    });

    it('should log a warning and not reuse workers with vitest <4.0.16', async () => {
      sinon.replace(vitestWrapper, 'version', '4.0.15');

      await sut.init();

      expect(project.config.pool).eq('threads');
      expect(project.config.poolRunner).undefined;
      sinon.assert.calledOnceWithExactly(
        testInjector.logger.warn,
        'Vitest pool workers will not be reused: `vitest.reuseWorkers` requires Vitest 4.0.16 or higher, found 4.0.15.',
      );
    });

    (
      [
        [{ isolate: true }, 'it requires `isolate: false`'],
        [
          { pool: 'vmThreads' },
          'it requires the `threads` or `forks` pool, found `vmThreads`',
        ],
        [
          { browser: { enabled: true } as TestProject['config']['browser'] },
          'browser mode is enabled',
        ],
        [
          {
            experimental: { viteModuleRunner: false },
          } as Partial<TestProject['config']>,
          'it requires the Vite module runner (`experimental.viteModuleRunner: false` loads modules with native `import()`, which `vi.resetModules()` cannot evaluate again)',
        ],
      ] as const
    ).forEach(([config, reason]) => {
      it(`should log a warning and not reuse workers when ${reason}`, async () => {
        Object.assign(project.config, config);
        const otherProject = createVitestProject();
        vitestStub.projects = [project, otherProject];

        await sut.init();

        expect(project.config.poolRunner).undefined;
        expect(otherProject.config.poolRunner).instanceOf(ReusablePool);
        sinon.assert.calledOnceWithExactly(
          testInjector.logger.warn,
          `Vitest pool workers of project "project" will not be reused: ${reason}.`,
        );
      });
    });

    it('should provide a new run id to projects that reuse workers for each run', async () => {
      const isolatedProject = createVitestProject({ isolate: true });
      vitestStub.projects = [project, isolatedProject];
      await sut.init();

      await sut.dryRun(factory.dryRunOptions());
      await sut.mutantRun(factory.mutantRunOptions());

      expect(project.provide.args).deep.eq([
        ['runId', 1],
        ['runId', 2],
      ]);
      sinon.assert.notCalled(isolatedProject.provide);
    });

    it('should wait for pending stops of the reusable pools before it starts a run', async () => {
      let resolveStops!: (settled: boolean) => void;
      const waitStub = sinon
        .stub(ReusablePool.prototype, 'waitForPendingStops')
        .returns(new Promise((resolve) => (resolveStops = resolve)));
      await sut.init();

      const run = sut.mutantRun(factory.mutantRunOptions());
      await new Promise((resolve) => setImmediate(resolve));
      sinon.assert.calledOnce(waitStub);
      sinon.assert.notCalled(vitestStub.start);
      resolveStops(true);
      await run;

      sinon.assert.calledOnce(vitestStub.start);
    });

    it('should log at debug level when pending stops did not settle in time', async () => {
      sinon.stub(ReusablePool.prototype, 'waitForPendingStops').resolves(false);
      await sut.init();

      await sut.mutantRun(factory.mutantRunOptions());

      sinon.assert.calledWithExactly(
        testInjector.logger.debug,
        'Vitest pool workers of project "project" did not stop in time; they will not be reused.',
      );
      sinon.assert.calledOnce(vitestStub.start);
    });

    it('should dispose the reusable pools after closing vitest', async () => {
      const disposeStub = sinon.stub(ReusablePool.prototype, 'dispose');
      const closeStub = sinon.stub<[], Promise<void>>().resolves();
      vitestStub.close = closeStub;
      vitestStub.onClose = sinon.stub();
      await sut.init();

      await sut.dispose();

      sinon.assert.calledOnce(disposeStub);
      sinon.assert.callOrder(closeStub, disposeStub);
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
