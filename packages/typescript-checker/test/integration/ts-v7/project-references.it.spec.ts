import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { expect } from 'chai';
import { Location, Mutant } from '@stryker-mutator/api/core';
import { CheckResult, CheckStatus } from '@stryker-mutator/api/check';
import {
  testInjector,
  factory,
  assertions,
} from '@stryker-mutator/test-helpers';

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
  'project-references',
);

describe('Typescript checker (native) on a project with project references', () => {
  let sut: NativeTypescriptChecker;

  function createSut(tsconfigFile: string) {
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

  afterEach(() => {
    sut.dispose();
  });

  describe('with a solution-style root tsconfig', () => {
    let filesBeforeInit: string[];

    beforeEach(() => {
      // Compare with the files before init, instead of a fixed list: Stryker
      // never copies *.tsbuildinfo files to its sandbox.
      filesBeforeInit = listProjectFiles();
      return createSut(resolveTestResource('tsconfig.root.json')).init();
    });

    it('should not write output to disk', () => {
      expect(
        fs.existsSync(resolveTestResource('dist')),
        'Output was written to disk!',
      ).false;
      const filesAfterInit = listProjectFiles();
      expect(
        filesAfterInit,
        `Output was written to disk! ${filesAfterInit.join(', ')}`,
      ).deep.eq(filesBeforeInit);
    });

    it('should be able to validate a mutant', async () => {
      const mutant = createMutant('job.ts', 'Starting job', 'stryker was here');
      const expectedResult: Record<string, CheckResult> = {
        [mutant.id]: { status: CheckStatus.Passed },
      };
      expect(await sut.check([mutant])).deep.eq(expectedResult);
    });

    it('should allow unused local variables in every project (override options)', async () => {
      const inSrc = createMutant(
        'job.ts',
        'toUpperCase(logText)',
        'toUpperCase("")',
        'src',
      );
      const inUtils = createMutant(
        'text.ts',
        'return text.toUpperCase();',
        'const unused = 42; return text;',
        'utils',
      );
      expect(await sut.check([inSrc, inUtils])).deep.eq({
        src: { status: CheckStatus.Passed },
        utils: { status: CheckStatus.Passed },
      });
    });

    it('should report an error in a referencing project once', async () => {
      const mutant = createMutant(
        'text.ts',
        'function toUpperCase',
        'function toUpper',
        'renamed',
      );
      const actual = await sut.check([mutant]);
      assertions.expectCompileError(actual.renamed);
      expect(actual.renamed.reason).has.string('job.ts(1,10): error TS2305');
      expect(actual.renamed.reason.match(/TS2305/g)).lengthOf(1);
    });

    it('should report an error in the mutated file of a referenced project', async () => {
      const mutant = createMutant(
        'math.ts',
        'return array.length;',
        'return array.lengthh;',
        'typo',
      );
      const actual = await sut.check([mutant]);
      assertions.expectCompileError(actual.typo);
      expect(actual.typo.reason).has.string('math.ts(2,16): error TS2551');
      expect(actual.typo.reason.match(/TS2551/g)).lengthOf(1);
    });

    it('should report a declaration error in the edited export', async () => {
      const mutant = createMutant('feature.ts', '&&', '||', 'operator');
      const actual = await sut.check([mutant]);
      assertions.expectCompileError(actual.operator);
      expect(actual.operator.reason).to.include(
        'feature.ts(3,14): error TS4094',
      );
      expect(actual.operator.reason.match(/TS4094/g)).lengthOf(1);
    });

    it('should report a declaration error in an unedited consumer and restore the baseline', async () => {
      // The original export is false. Flipping the flag exposes an anonymous
      // class with a private member that cannot appear in a declaration file.
      const invalid = createMutant('flag.ts', 'false', 'true', 'invalid');
      const valid = createMutant('flag.ts', 'false', '!true', 'valid');
      const actual = await sut.check([
        invalid,
        valid,
        { ...invalid, id: 'again' },
      ]);
      assertions.expectCompileError(actual.invalid);
      expect(actual.invalid.reason).to.include(
        'feature.ts(3,14): error TS4094',
      );
      expect(actual.valid.status).eq(CheckStatus.Passed);
      expect(actual.again).deep.eq(actual.invalid);
      expect(listProjectFiles()).deep.eq(filesBeforeInit);
    });

    it('should check the files of every project one-by-one', async () => {
      const groups = await sut.group([
        createMutant('job.ts', 'Starting job', '', '42'),
        createMutant('text.ts', 'toUpperCase()', 'toLowerCase()', '43'),
        createMutant('math.ts', 'array.length', '1', '44'),
      ]);
      expect(groups).deep.eq([['42'], ['43'], ['44']]);
    });
  });

  it('should check inherited declaration settings even with noEmit', async () => {
    await createSut(resolveTestResource('src', 'tsconfig.no-emit.json')).init();
    const mutant = createMutant('flag.ts', 'false', 'true', 'feature');
    const actual = await sut.check([mutant]);
    assertions.expectCompileError(actual.feature);
    expect(actual.feature.reason).to.include('feature.ts(3,14): error TS4094');
  });

  it('should skip declaration diagnostics for a consumer with declarations disabled', async () => {
    await createSut(
      resolveTestResource('src', 'tsconfig.no-declarations.json'),
    ).init();
    const mutant = createMutant('flag.ts', 'false', 'true', 'feature');
    const actual = await sut.check([mutant]);
    expect(actual.feature.status).eq(CheckStatus.Passed);
  });

  it('should open referenced projects of a leaf tsconfig', async () => {
    await createSut(resolveTestResource('src', 'tsconfig.json')).init();
    const actual = await sut.check([
      createMutant(
        'text.ts',
        'function toUpperCase',
        'function toUpper',
        'renamed',
      ),
    ]);
    assertions.expectCompileError(actual.renamed);
    expect(actual.renamed.reason).has.string('job.ts(1,10): error TS2305');
  });
});

function listProjectFiles(): string[] {
  return fs
    .readdirSync(resolveTestResource(), { recursive: true, encoding: 'utf8' })
    .sort();
}

describe('Typescript checker (native) on project references with source redirects disabled', () => {
  const resolveFixture = path.resolve.bind(
    path,
    resolveTestResource(),
    '..',
    'project-references-without-source-redirect',
  );
  let sut: NativeTypescriptChecker;

  beforeEach(() => {
    (
      testInjector.options as TypescriptCheckerOptionsWithStrykerOptions
    ).typescriptChecker = {
      typescriptModule: '@typescript/native',
      prioritizePerformanceOverAccuracy: true,
    };
    testInjector.options.tsconfigFile = resolveFixture('tsconfig.json');
    sut = testInjector.injector.injectFunction(
      createTypescriptChecker,
    ) as NativeTypescriptChecker;
    // Without the override, this fails with TS6305, because there is no build output.
    return sut.init();
  });

  afterEach(() => {
    sut.dispose();
  });

  it('should report an error that a mutant in a referenced project causes in its consumer', async () => {
    const fileName = resolveFixture('lib', 'greet.ts');
    const findText = 'function greet';
    const lines = fs.readFileSync(fileName, 'utf8').split('\n');
    const line = lines.findIndex((l) => l.includes(findText));
    const column = lines[line].indexOf(findText);
    const mutant = factory.mutant({
      id: 'renamed',
      fileName,
      mutatorName: 'foo-mutator',
      location: {
        start: { line, column },
        end: { line, column: column + findText.length },
      },
      replacement: 'function welcome',
    });
    const actual = await sut.check([mutant]);
    assertions.expectCompileError(actual.renamed);
    expect(actual.renamed.reason).has.string('main.ts(1,10): error TS2305');
  });
});

const files = {
  'feature.ts': 'src',
  'index.ts': 'src',
  'job.ts': 'src',
  'math.ts': 'utils',
  'flag.ts': 'utils',
  'text.ts': 'utils',
} as const;

function createMutant(
  fileName: keyof typeof files,
  findText: string,
  replacement: string,
  id = '42',
): Mutant {
  const fullName = resolveTestResource(files[fileName], fileName);
  const lines = fs.readFileSync(fullName, 'utf8').split('\n');
  const lineNumber = lines.findIndex((l) => l.includes(findText));
  if (lineNumber === -1) {
    throw new Error(`Cannot find ${findText} in ${fileName}`);
  }
  const textColumn = lines[lineNumber].indexOf(findText);
  const location: Location = {
    start: { line: lineNumber, column: textColumn },
    end: { line: lineNumber, column: textColumn + findText.length },
  };
  return factory.mutant({
    id,
    fileName: fullName,
    mutatorName: 'foo-mutator',
    location,
    replacement,
  });
}
