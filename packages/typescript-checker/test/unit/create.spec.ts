import { testInjector } from '@stryker-mutator/test-helpers';
import { expect } from 'chai';

import {
  createTypescriptChecker,
  strykerValidationSchema,
} from '../../src/index.js';
import { TypescriptChecker } from '../../src/typescript-checker.js';
import { NativeTypescriptChecker } from '../../src/ts-native/native-typescript-checker.js';
import { getCompilerKind } from '../../src/typescript-module.js';
import type { TypescriptCheckerOptionsWithStrykerOptions } from '../../src/typescript-checker-options-with-stryker-options.js';

describe(getCompilerKind.name, () => {
  for (const version of ['3.6.0', '4.0.0', '5.4.0-beta', '6.0.3']) {
    it(`should use the classic checker for TypeScript ${version}`, () => {
      expect(getCompilerKind('typescript', version)).eq('classic');
    });
  }

  for (const version of ['7.1.0', '7.1.2', '8.0.0']) {
    it(`should use the native checker for TypeScript ${version}`, () => {
      expect(getCompilerKind('typescript', version)).eq('native');
    });
  }

  for (const version of [
    '3.5.0',
    '3.5.0-beta',
    '7.0.0-rc',
    '7.0.0',
    '7.0.2',
    '7.1.0-rc',
    'invalid',
  ]) {
    it(`should reject TypeScript ${version} before initializing either compiler`, () => {
      expect(() => getCompilerKind('my-compiler', version)).to.throw(
        `Unsupported my-compiler@${version}. Install TypeScript 7.1 or later`,
      );
    });
  }
});

describe(createTypescriptChecker.name, () => {
  function create(typescriptModule: string) {
    (
      testInjector.options as TypescriptCheckerOptionsWithStrykerOptions
    ).typescriptChecker = {
      typescriptModule,
      prioritizePerformanceOverAccuracy: true,
    };
    return testInjector.injector.injectFunction(createTypescriptChecker);
  }

  it('should select the configured package independently for each checker', () => {
    expect(create('typescript')).instanceOf(TypescriptChecker);
    expect(create('@typescript/native')).instanceOf(NativeTypescriptChecker);
    expect(create('typescript')).instanceOf(TypescriptChecker);
  });

  it('should default to typescript and omit the preview flag', () => {
    const { properties } = strykerValidationSchema.properties.typescriptChecker;
    expect(properties).to.have.keys(
      'prioritizePerformanceOverAccuracy',
      'typescriptModule',
    );
    expect(properties.typescriptModule.default).eq('typescript');
  });
});
