import path from 'path';
import { fileURLToPath } from 'url';
import { setTimeout } from 'timers/promises';

import { expect } from 'chai';
import { CheckStatus } from '@stryker-mutator/api/check';
import {
  assertions,
  factory,
  testInjector,
} from '@stryker-mutator/test-helpers';

import { createTypescriptChecker } from '../../src/index.js';
import { TypescriptChecker } from '../../src/typescript-checker.js';
import { TypescriptCheckerOptionsWithStrykerOptions } from '../../src/typescript-checker-options-with-stryker-options.js';

const resource = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../testResources/shared-project-sources',
);

const label = factory.mutant({
  id: 'label',
  fileName: path.join(resource, 'app/label.ts'),
  replacement: '""',
  location: { start: { line: 0, column: 21 }, end: { line: 0, column: 26 } },
});
const answer = factory.mutant({
  id: 'answer',
  fileName: path.join(resource, 'lib/answer.ts'),
  replacement: '{}',
  location: { start: { line: 0, column: 33 }, end: { line: 2, column: 1 } },
});
const count = factory.mutant({
  id: 'count',
  fileName: path.join(resource, 'lib/count.ts'),
  replacement: '{}',
  location: { start: { line: 0, column: 24 }, end: { line: 2, column: 1 } },
});
const greeting = factory.mutant({
  id: 'greeting',
  fileName: path.join(resource, 'lib/greeting.ts'),
  replacement: '""',
  location: { start: { line: 0, column: 24 }, end: { line: 0, column: 31 } },
});

const extra = factory.mutant({
  id: 'extra',
  fileName: path.join(resource, 'lib/nested/extra.ts'),
  replacement: '{}',
  location: { start: { line: 0, column: 24 }, end: { line: 2, column: 1 } },
});

describe('Typescript checker on projects sharing source files', () => {
  let sut: TypescriptChecker;

  async function check(mutant: ReturnType<typeof factory.mutant>) {
    // Avoid the separate same-millisecond timestamp issue (#6141).
    await setTimeout(2);
    return (await sut.check([mutant]))[mutant.id];
  }

  beforeEach(async () => {
    (
      testInjector.options as TypescriptCheckerOptionsWithStrykerOptions
    ).typescriptChecker = {
      prioritizePerformanceOverAccuracy: false,
      experimentalNativePreview: false,
    };
    testInjector.options.tsconfigFile = path.join(resource, 'tsconfig.json');
    sut = testInjector.injector.injectFunction(
      createTypescriptChecker,
    ) as TypescriptChecker;
    await sut.init();
  });

  it('should report compile errors in a project importing a non-root source file', async () => {
    const result = await check(count);
    assertions.expectCompileError(result);
    expect(result.reason).contains('app/main.ts(5,24): error TS2362');
  });

  it('should check a source file that is not a root of any project', async () => {
    const result = await check(extra);
    assertions.expectCompileError(result);
    expect(result.reason).contains('app/main.ts(8,27): error TS2362');
    expect(await check(greeting)).deep.eq({ status: CheckStatus.Passed });
  });

  it('should attribute an imported source error to the correct mutant in a group', async () => {
    const result = await sut.check([count, greeting]);
    assertions.expectCompileError(result.count);
    expect(result.count.reason).contains('app/main.ts(5,24): error TS2362');
    expect(result.greeting).deep.eq({ status: CheckStatus.Passed });
  });

  it('should clear errors from an earlier mutant in a project importing a non-root source file', async () => {
    await check(label);
    const result = await check(answer);
    assertions.expectCompileError(result);
    expect(result.reason).contains('lib/answer.ts(1,27): error TS2355');
    // Both projects compile this source, so both report the error.
    expect(result.reason.match(/TS2355/g)).to.have.lengthOf(2);
    expect(await check(greeting)).deep.eq({
      status: CheckStatus.Passed,
    });
  });

  it('should report the current error instead of an earlier mutant error', async () => {
    await check(label);
    await check(answer);
    const result = await check(count);
    assertions.expectCompileError(result);
    expect(result.reason).contains('app/main.ts(5,24): error TS2362');
    expect(result.reason).not.contains('TS2355');
  });
});
