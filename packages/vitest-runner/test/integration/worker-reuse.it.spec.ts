import fs from 'fs/promises';
import path from 'path';

import {
  assertions,
  factory,
  testInjector,
  TempTestDirectorySandbox,
} from '@stryker-mutator/test-helpers';
import {
  MutantRunOptions,
  MutantRunStatus,
} from '@stryker-mutator/api/test-runner';
import { MutantCoverage } from '@stryker-mutator/api/core';
import { expect } from 'chai';

import {
  createVitestTestRunnerFactory,
  VitestTestRunner,
} from '../../src/vitest-test-runner.js';
import { VitestRunnerOptionsWithStrykerOptions } from '../../src/vitest-runner-options-with-stryker-options.js';
import { VitestRunnerOptions } from '../../src-generated/vitest-runner-options.js';
import { createVitestRunnerOptions } from '../util/factories.js';

const piTest = 'tests/pi.spec.ts#pi should be 3.14';
const addTest = 'tests/add.spec.ts#add should add two numbers';
const sumTest = 'tests/sum.spec.ts#sum should sum up to n';
const counterTest = 'tests/counter.spec.ts#counter should start at zero';
const exitTest = 'exit-tests/exit.spec.ts#exit should not exit the worker';

describe('VitestRunner with `reuseWorkers`', () => {
  let sandbox: TempTestDirectorySandbox;
  const runners: VitestTestRunner[] = [];

  beforeEach(async () => {
    sandbox = new TempTestDirectorySandbox('worker-reuse');
    await sandbox.init();
  });

  afterEach(async () => {
    await Promise.all(runners.splice(0).map((runner) => runner.dispose()));
    await sandbox.dispose();
  });

  async function createRunner(
    overrides?: Partial<VitestRunnerOptions>,
  ): Promise<VitestTestRunner> {
    (testInjector.options as VitestRunnerOptionsWithStrykerOptions).vitest =
      createVitestRunnerOptions({
        related: false,
        reuseWorkers: true,
        ...overrides,
      });
    const runner = testInjector.injector.injectFunction(
      createVitestTestRunnerFactory('__stryker2__'),
    );
    runners.push(runner);
    await runner.init();
    return runner;
  }

  async function readVitestPoolWorkers(): Promise<string[]> {
    const content = await fs.readFile(
      path.resolve(sandbox.tmpDir, 'vitest-pool-workers.txt'),
      'utf8',
    );
    return [...new Set(content.trim().split('\n'))];
  }

  function mutantRunOptions(
    id: string,
    testFilter: string[] | undefined,
    overrides?: Partial<MutantRunOptions>,
  ): MutantRunOptions {
    return factory.mutantRunOptions({
      activeMutant: factory.mutant({ id }),
      sandboxFileName: path.resolve(sandbox.tmpDir, 'math.ts'),
      mutantActivation: 'runtime',
      testFilter,
      hitLimit: 1000,
      ...overrides,
    });
  }

  function coveredMutants(coverage: MutantCoverage | undefined) {
    return {
      static: Object.keys(coverage?.static ?? {}),
      perTest: Object.fromEntries(
        Object.entries(coverage?.perTest ?? {}).map(([testId, data]) => [
          testId,
          Object.keys(data),
        ]),
      ),
    };
  }

  (['threads', 'forks'] as const).forEach((pool) => {
    describe(`using the ${pool} pool`, () => {
      it('should reuse the same Vitest pool worker for consecutive runs', async () => {
        const sut = await createRunner({ pool });

        await sut.dryRun(factory.dryRunOptions());
        await sut.mutantRun(mutantRunOptions('2', [addTest]));
        await sut.mutantRun(mutantRunOptions('8', [sumTest]));
        await sut.mutantRun(mutantRunOptions('1', undefined));

        expect(await readVitestPoolWorkers()).lengthOf(1);
      });

      it('should report the same results as a runner without `reuseWorkers`', async () => {
        const mutants = [
          mutantRunOptions('2', [addTest]),
          mutantRunOptions('2', [sumTest]),
          mutantRunOptions('0', [piTest], { mutantActivation: 'static' }),
          mutantRunOptions('8', [sumTest, addTest]),
          mutantRunOptions('6', undefined),
          mutantRunOptions('1', [counterTest]),
        ];
        const sut = await createRunner({ pool });
        const reuseStatuses: MutantRunStatus[] = [];
        for (const options of mutants) {
          reuseStatuses.push((await sut.mutantRun(options)).status);
        }
        const freshStatuses: MutantRunStatus[] = [];
        for (const options of mutants) {
          const freshRunner = await createRunner({
            pool,
            reuseWorkers: false,
          });
          freshStatuses.push((await freshRunner.mutantRun(options)).status);
        }

        expect(reuseStatuses).deep.eq(freshStatuses);
        expect(reuseStatuses).deep.eq([
          MutantRunStatus.Killed,
          MutantRunStatus.Survived,
          MutantRunStatus.Killed,
          MutantRunStatus.Killed,
          MutantRunStatus.Killed,
          MutantRunStatus.Survived,
        ]);
      });

      it('should kill a static mutant and not apply it in the next run', async () => {
        const sut = await createRunner({ pool });

        const staticResult = await sut.mutantRun(
          mutantRunOptions('0', [piTest], { mutantActivation: 'static' }),
        );
        const nextResult = await sut.mutantRun(
          mutantRunOptions('2', [sumTest, piTest]),
        );

        assertions.expectKilled(staticResult);
        assertions.expectSurvived(nextResult);
        expect(await readVitestPoolWorkers()).lengthOf(1);
      });

      it('should not leak module state from one run into the next', async () => {
        const sut = await createRunner({ pool });

        const firstResult = await sut.mutantRun(
          mutantRunOptions('2', [counterTest]),
        );
        const secondResult = await sut.mutantRun(
          mutantRunOptions('8', [counterTest]),
        );

        assertions.expectSurvived(firstResult);
        assertions.expectSurvived(secondResult);
        expect(await readVitestPoolWorkers()).lengthOf(1);
      });

      it('should report a timeout when the hit limit is reached and recover in the next run', async () => {
        const sut = await createRunner({ pool });

        const infiniteLoopResult = await sut.mutantRun(
          mutantRunOptions('9', [sumTest], { hitLimit: 10 }),
        );
        const nextResult = await sut.mutantRun(
          mutantRunOptions('8', [sumTest], { hitLimit: 10 }),
        );

        assertions.expectTimeout(infiniteLoopResult);
        expect(infiniteLoopResult.reason).contains('Hit limit reached');
        assertions.expectKilled(nextResult);
      });

      (['perTest', 'all'] as const).forEach((coverageAnalysis) => {
        it(`should report the same dry-run coverage as a runner without \`reuseWorkers\` (coverageAnalysis ${coverageAnalysis})`, async () => {
          const options = factory.dryRunOptions({ coverageAnalysis });
          const sut = await createRunner({ pool });
          const actual = await sut.dryRun(options);
          const freshRunner = await createRunner({ pool, reuseWorkers: false });
          const expected = await freshRunner.dryRun(options);

          assertions.expectCompleted(actual);
          assertions.expectCompleted(expected);
          // Hit counts accumulate over test files with `isolate: false` (https://github.com/stryker-mutator/stryker-js/issues/6352), so compare the covered mutants
          expect(coveredMutants(actual.mutantCoverage)).deep.eq(
            coveredMutants(expected.mutantCoverage),
          );
          expect(coveredMutants(actual.mutantCoverage)).deep.eq({
            static: ['0'],
            perTest: {
              [addTest]: ['1', '2'],
              [sumTest]: ['3', '4', '5', '6', '7', '8', '9'],
            },
          });
          expect(actual.tests.map(({ id }) => id).sort()).deep.eq([
            addTest,
            counterTest,
            piTest,
            sumTest,
          ]);
        });
      });

      it('should fail a test that calls `process.exit` in a later run like a runner without `reuseWorkers`, and keep the worker', async () => {
        const sut = await createRunner({
          pool,
          configFile: 'vitest.exit.config.js',
        });
        await sut.mutantRun(mutantRunOptions('2', [addTest]));
        const exitResult = await sut.mutantRun(
          mutantRunOptions('2', [exitTest]),
        );
        const nextResult = await sut.mutantRun(
          mutantRunOptions('2', [addTest]),
        );
        const poolWorkers = await readVitestPoolWorkers();
        const freshRunner = await createRunner({
          pool,
          configFile: 'vitest.exit.config.js',
          reuseWorkers: false,
        });
        const freshResult = await freshRunner.mutantRun(
          mutantRunOptions('2', [exitTest]),
        );

        assertions.expectKilled(exitResult);
        assertions.expectKilled(freshResult);
        expect(exitResult.killedBy).deep.eq(freshResult.killedBy);
        expect(exitResult.failureMessage).contains(
          'process.exit unexpectedly called with "3"',
        );
        assertions.expectKilled(nextResult);
        expect(poolWorkers).lengthOf(1);
      });
    });
  });
});
