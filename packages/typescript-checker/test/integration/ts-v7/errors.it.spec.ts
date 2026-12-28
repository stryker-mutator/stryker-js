import path from 'path';
import { fileURLToPath } from 'url';

import { testInjector } from '@stryker-mutator/test-helpers';
import { expect } from 'chai';
import sinon from 'sinon';
import { API } from '@typescript/native/sync';

import { createTypescriptChecker } from '../../../src/index.js';
import { NativeTypescriptChecker } from '../../../src/ts-native/native-typescript-checker.js';
import type { TypescriptCheckerOptionsWithStrykerOptions } from '../../../src/typescript-checker-options-with-stryker-options.js';

const resolveTestResource = path.resolve.bind(
  path,
  path.dirname(fileURLToPath(import.meta.url)),
  '..' /* ts-v7 */,
  '..' /* integration */,
  '..' /* test */,
  '..' /* dist */,
  'testResources',
);

describe('Typescript checker (native) errors', () => {
  let sut: NativeTypescriptChecker | undefined;

  afterEach(() => {
    sut?.dispose();
    sut = undefined;
  });

  function createSut(tsconfigFile: string): NativeTypescriptChecker {
    (
      testInjector.options as TypescriptCheckerOptionsWithStrykerOptions
    ).typescriptChecker = {
      typescriptModule: '@typescript/native',
      prioritizePerformanceOverAccuracy: true,
    };
    testInjector.options.tsconfigFile = tsconfigFile;
    sut = testInjector.injector.injectFunction(
      createTypescriptChecker,
    ) as NativeTypescriptChecker;
    return sut;
  }

  it('should reject initialization if initial compilation failed', async () => {
    const close = sinon.spy(API.prototype, 'close', ['get']);
    const sut = createSut(
      resolveTestResource('errors', 'compile-error', 'tsconfig.json'),
    );
    await expect(sut.init()).rejectedWith(
      'Typescript error(s) found in dry run compilation: testResources/errors/compile-error/add.ts(2,3): error TS2322:',
    );
    expect(close.get).calledOnce;
    sut.dispose();
    expect(close.get).calledOnce;
  });

  it('should check implicit declarations in a composite project even with noEmit', async () => {
    const sut = createSut(
      resolveTestResource('errors', 'declaration', 'tsconfig.json'),
    );
    await expect(sut.init()).rejectedWith('feature.ts(1,14): error TS4094');
  });

  for (const [config, expectedCodes] of [
    ['tsconfig.mixed.json', ['TS2322', 'TS4094']],
    ['tsconfig.no-emit.json', ['TS2322']],
    ['tsconfig.no-emit-on-error.json', ['TS2322']],
  ] as const) {
    it(`should respect the project's emit settings when ordinary errors exist (${config})`, async () => {
      const sut = createSut(
        resolveTestResource('errors', 'declaration', config),
      );
      const error = await sut.init().catch((reason: unknown) => reason);
      expect(error).instanceOf(Error);
      expect((error as Error).message.match(/TS\d+/g)?.sort()).deep.eq(
        expectedCodes,
      );
    });
  }

  it('should report a missing type library once without inventing a source location', async () => {
    const sut = createSut(
      resolveTestResource('single-project', 'tsconfig.missing-types.json'),
    );
    const error = await sut.init().catch((reason: unknown) => reason);
    expect(error).instanceOf(Error);
    const { message } = error as Error;
    expect(message).includes(
      "error TS2688: Cannot find type definition file for 'missing-native-checker-types'",
    );
    expect(message.match(/TS2688/g)).to.have.lengthOf(1);
    expect(message).not.to.include('undefined(');
  });

  it('should reject initialization if tsconfig was invalid', async () => {
    const sut = createSut(
      resolveTestResource('errors', 'invalid-tsconfig', 'tsconfig.json'),
    );
    const result = sut.init();
    await expect(result).rejectedWith(
      'Typescript error(s) found in dry run compilation:',
    );
    await expect(result).rejectedWith(
      'testResources/errors/invalid-tsconfig/tsconfig.json(1,1): error TS1005:',
    );
    await expect(result).rejectedWith('tsconfig.json(1,8): error TS1136:');
  });

  it("should reject when tsconfig file doesn't exist", async () => {
    const sut = createSut(
      resolveTestResource('errors', 'empty-dir', 'tsconfig.json'),
    );
    await expect(sut.init()).rejectedWith(
      `The tsconfig file does not exist at: "${resolveTestResource(
        'errors',
        'empty-dir',
        'tsconfig.json',
      )}". Please configure the tsconfig file in your stryker.conf file using "tsconfigFile"`,
    );
  });
});
