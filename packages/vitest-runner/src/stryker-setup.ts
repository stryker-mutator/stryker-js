import type { MutantCoverage } from '@stryker-mutator/api/core';
import type { MutantActivation } from '@stryker-mutator/api/test-runner';
import {
  beforeEach,
  afterAll,
  beforeAll,
  afterEach,
  inject,
  vi,
  RunnerTestSuite,
  RunnerTestCase,
} from 'vitest';

// This file is copied to the sandbox dir, don't import anything local!
// See https://github.com/stryker-mutator/stryker-js/issues/5305

const globalNamespace = inject('globalNamespace');
const mutantActivation = inject('mutantActivation');
const mode = inject('mode');

const ns = globalThis[globalNamespace] || (globalThis[globalNamespace] = {});
ns.hitLimit = inject('hitLimit');
const isGreaterThanVitest4Point1 = inject('isGreaterThanVitest4Point1');
// Must match the separator the runner filters with; see test-helpers.ts
const testNameSeparator = inject('testNameSeparator');

const runId = inject('runId');
// A reused Vitest pool worker keeps the modules of the previous run.
// Reset them before the first test file of a run imports them.
const runState = ns as { runId?: number };
if (runId !== undefined && runState.runId !== runId) {
  runState.runId = runId;
  vi.resetModules();
}

if (mode === 'mutant') {
  if (runId !== undefined) {
    // A reused Vitest pool worker still holds the state of the previous run
    ns.hitCount = undefined;
  }
  beforeAll(() => {
    ns.hitCount = 0;
  });

  if (mutantActivation === 'static') {
    ns.activeMutant = inject('activeMutant');
  } else {
    if (runId !== undefined) {
      ns.activeMutant = undefined;
    }
    beforeAll(() => {
      ns.activeMutant = inject('activeMutant');
    });
  }

  if (isGreaterThanVitest4Point1) {
    // Vitest's hooks API requires this empty destructure to allow access to suite.meta
    // eslint-disable-next-line no-empty-pattern
    afterAll(({}, suite) => {
      suite.meta.hitCount = ns.hitCount;
    });
  } else {
    // @ts-expect-error This was changed in Vitest v4.1
    afterAll(({ meta }) => {
      meta.hitCount = ns.hitCount;
    });
  }
} else {
  ns.activeMutant = undefined;

  beforeEach(({ task }) => {
    ns.currentTestId = toRawTestId(task, testNameSeparator);
  });

  afterEach(() => {
    ns.currentTestId = undefined;
  });

  if (isGreaterThanVitest4Point1) {
    // Vitest's hooks API requires this empty destructure to allow access to suite.meta
    // eslint-disable-next-line no-empty-pattern
    afterAll(({}, suite) => {
      suite.meta.mutantCoverage = ns.mutantCoverage;
    });
  } else {
    // @ts-expect-error This was changed in Vitest v4.1
    afterAll(({ meta }) => {
      meta.mutantCoverage = ns.mutantCoverage;
    });
  }
}

// Stryker disable all: this file is copied to the sandbox dir
function collectTestName(
  {
    name,
    suite,
  }: {
    name: string;
    suite?: RunnerTestSuite;
  },
  separator: string,
): string {
  const nameParts = [name];
  let currentSuite = suite;
  while (currentSuite) {
    nameParts.unshift(currentSuite.name);
    currentSuite = currentSuite.suite;
  }
  return nameParts.join(separator).trim();
}

function toRawTestId(test: RunnerTestCase, separator: string): string {
  return `${test.file?.filepath ?? 'unknown.js'}#${collectTestName(test, separator)}`;
}
// Stryker restore all

declare module 'vitest' {
  interface ProvidedContext {
    globalNamespace: '__stryker__' | '__stryker2__';
    hitLimit: number | undefined;
    mutantActivation: MutantActivation;
    activeMutant: string | undefined;
    mode: 'mutant' | 'dry-run';
    isGreaterThanVitest4Point1: boolean;
    testNameSeparator: string;
    runId: number | undefined;
  }
  interface TaskMeta {
    hitCount: number | undefined;
    mutantCoverage: MutantCoverage | undefined;
  }
}
