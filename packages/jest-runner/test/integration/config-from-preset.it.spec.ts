import { commonTokens } from '@stryker-mutator/api/plugin';
import { TestStatus } from '@stryker-mutator/api/test-runner';
import {
  assertions,
  factory,
  testInjector,
} from '@stryker-mutator/test-helpers';
import { expect } from 'chai';

import { JestOptions } from '../../src-generated/jest-runner-options.js';
import { JestRunnerOptionsWithStrykerOptions } from '../../src/jest-runner-options-with-stryker-options.js';
import { jestTestRunnerFactory } from '../../src/jest-test-runner.js';
import { createJestOptions } from '../helpers/producers.js';
import { resolveTestResource } from '../helpers/resolve-test-resource.js';

describe('jest with config provided by a preset', () => {
  function createSut(overrides?: Partial<JestOptions>) {
    const options: JestRunnerOptionsWithStrykerOptions =
      factory.strykerWithPluginOptions({
        jest: createJestOptions(overrides),
      });
    return testInjector.injector
      .provideValue(commonTokens.options, options)
      .injectFunction(jestTestRunnerFactory);
  }

  beforeEach(() => {
    process.chdir(resolveTestResource('config-from-preset'));
  });

  it('should use the testEnvironment of the preset when coverage analysis is enabled', async () => {
    const sut = createSut();
    await sut.init();

    const actual = await sut.dryRun(
      factory.dryRunOptions({ coverageAnalysis: 'all' }),
    );

    assertions.expectCompleted(actual);
    expect(actual.tests.map(({ name, status }) => ({ name, status }))).deep.eq([
      { name: 'foo should be 42', status: TestStatus.Success },
      {
        name: 'should run in the jsdom environment from the preset',
        status: TestStatus.Success,
      },
    ]);
  });

  it('should extend the roots of the preset with the file under test', async () => {
    const sut = createSut({ enableFindRelatedTests: true });
    await sut.init();

    const actual = await sut.mutantRun(
      factory.mutantRunOptions({
        activeMutant: factory.mutant({ id: '1' }),
        sandboxFileName: 'src/foo.js',
      }),
    );

    assertions.expectKilled(actual);
    expect(actual.killedBy).deep.eq(['foo should be 42']);
  });
});

describe('jest with a testEnvironment only jest can resolve', () => {
  beforeEach(() => {
    process.chdir(resolveTestResource('testEnvironment-from-rootDir'));
  });

  it('should use the testEnvironment jest resolves when coverage analysis is enabled', async () => {
    const sut = testInjector.injector
      .provideValue(
        commonTokens.options,
        factory.strykerWithPluginOptions({ jest: createJestOptions() }),
      )
      .injectFunction(jestTestRunnerFactory);
    await sut.init();

    const actual = await sut.dryRun(
      factory.dryRunOptions({ coverageAnalysis: 'all' }),
    );

    assertions.expectCompleted(actual);
    expect(actual.tests.map(({ name, status }) => ({ name, status }))).deep.eq([
      {
        name: 'should run in the jsdom environment from <rootDir>',
        status: TestStatus.Success,
      },
    ]);
  });
});
