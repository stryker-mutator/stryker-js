import path from 'path';

import { testInjector } from '@stryker-mutator/test-helpers';
import { Snapshot } from '@typescript/native/sync';
import { expect } from 'chai';
import sinon from 'sinon';

import { createTypescriptChecker } from '../../../src/index.js';
import type { NativeTypescriptChecker } from '../../../src/ts-native/native-typescript-checker.js';
import type { TypescriptCheckerOptionsWithStrykerOptions } from '../../../src/typescript-checker-options-with-stryker-options.js';

describe('Native TypeScript compiler options', () => {
  for (const [fixture, count] of [
    ['single-project', 1],
    ['project-references-without-source-redirect', 3],
  ] as const) {
    it(`should use singleThreaded in every project of ${fixture}`, async () => {
      const options =
        testInjector.options as TypescriptCheckerOptionsWithStrykerOptions;
      options.typescriptChecker = {
        typescriptModule: '@typescript/native',
        prioritizePerformanceOverAccuracy: true,
      };
      options.tsconfigFile = path.resolve(
        import.meta.dirname,
        '../../../../testResources',
        fixture,
        'tsconfig.json',
      );
      const getProjects = sinon.spy(Snapshot.prototype, 'getProjects');
      const sut = testInjector.injector.injectFunction(
        createTypescriptChecker,
      ) as NativeTypescriptChecker;
      try {
        await sut.init();
        const projects = getProjects.firstCall.returnValue;
        expect(projects).lengthOf(count);
        for (const project of projects) {
          expect(
            project.program.getCompilerOptions(),
            project.configFileName,
          ).to.have.property('singleThreaded', true);
        }
      } finally {
        sut.dispose();
      }
    });
  }
});
