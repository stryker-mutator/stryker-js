import { createRequire } from 'node:module';

import { expect } from 'chai';

import {
  expectMetricsJsonToMatchSnapshot,
  readMutationTestingJsonResult,
} from '../../../helpers.js';

describe('TypeScript checker selection', () => {
  it('should report the expected mutation score', async () => {
    await expectMetricsJsonToMatchSnapshot();
  });

  it('should agree on every mutant with distinct classic and native peers', async () => {
    const classic = await readMutationTestingJsonResult();
    const native = await readMutationTestingJsonResult(
      'reports/mutation/mutation-native.json',
    );

    expect(checkerVersion(classic)).to.match(/^6\./);
    expect(checkerVersion(native)).to.match(/^7\./);
    expect(outcomes(native)).to.have.deep.members(outcomes(classic));
  });
});

// The report's dependency table describes the cwd. Resolve from the plugin
// itself so accidentally running the same checker twice fails this test.
/** @param {import('mutation-testing-report-schema/api').MutationTestResult} report */
function checkerVersion(report) {
  const { plugins } =
    /** @type {import('@stryker-mutator/api/core').StrykerOptions} */ (
      report.config
    );
  const checker = plugins.find((plugin) =>
    plugin
      .replaceAll('\\', '/')
      .includes('/@stryker-mutator/typescript-checker/'),
  );
  expect(checker, 'TypeScript checker plugin path').to.be.a('string');
  return createRequire(checker)('typescript').version;
}

/** @param {import('mutation-testing-report-schema/api').MutationTestResult} report */
function outcomes(report) {
  return Object.entries(report.files).flatMap(([file, { mutants }]) =>
    mutants.map((mutant) => ({
      file,
      location: mutant.location,
      mutatorName: mutant.mutatorName,
      replacement: mutant.replacement,
      status: mutant.status,
      diagnostic: mutant.statusReason?.match(/TS\d+/)?.[0],
      testsCompleted: mutant.testsCompleted,
    })),
  );
}
