import { testInjector } from '@stryker-mutator/test-helpers';
import { expect } from 'chai';
import sinon from 'sinon';

import {
  createTypescriptChecker,
  strykerValidationSchema,
} from '../../src/index.js';
import { TypescriptChecker } from '../../src/typescript-checker.js';
import { NativeTypescriptChecker } from '../../src/ts-native/native-typescript-checker.js';
import { typescriptModule } from '../../src/typescript-module.js';

describe(createTypescriptChecker.name, () => {
  function createWithVersion(version: string) {
    sinon.stub(typescriptModule, 'version').value(version);
    return testInjector.injector.injectFunction(createTypescriptChecker);
  }

  for (const version of ['3.6.0', '4.0.0', '5.4.0-beta', '6.0.3']) {
    it(`should use the classic checker for TypeScript ${version} without loading native modules`, () => {
      const load = sinon.spy(typescriptModule, 'importModule');
      expect(createWithVersion(version)).instanceOf(TypescriptChecker);
      expect(load).not.called;
    });
  }

  for (const version of ['7.1.0', '7.1.2', '8.0.0']) {
    it(`should automatically use the native checker for TypeScript ${version}`, () => {
      expect(createWithVersion(version)).instanceOf(NativeTypescriptChecker);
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
      const load = sinon.spy(typescriptModule, 'importModule');
      expect(() => createWithVersion(version)).to.throw(
        `Unsupported typescript@${version}. Install TypeScript 7.1 or later`,
      );
      expect(load).not.called;
    });
  }

  it('should only expose the classic performance setting', () => {
    expect(
      strykerValidationSchema.properties.typescriptChecker.properties,
    ).to.have.keys('prioritizePerformanceOverAccuracy');
  });
});
