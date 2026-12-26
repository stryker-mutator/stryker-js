import { expect } from 'chai';

import {
  expectMetricsJsonToMatchSnapshot,
  readMutationTestingJsonResult,
  readLogFile,
} from '../../../helpers.js';

describe('TypeScript checker selection', () => {
  it('should report the expected mutation score', async () => {
    await expectMetricsJsonToMatchSnapshot();
  });

  it('should agree on every mutant with the classic alias and default native compiler', async () => {
    const classic = await readMutationTestingJsonResult();
    const native = await readMutationTestingJsonResult(
      'reports/mutation/mutation-native.json',
    );

    expect(classic.config).to.have.nested.property(
      'typescriptChecker.typescriptModule',
      'typescript-classic',
    );
    expect(native.config).to.have.nested.property(
      'typescriptChecker.typescriptModule',
      'typescript',
    );
    // Both runs append to the same log and use one checker worker each.
    // Comparing the scores alone would also pass if both ran the same compiler.
    expect(
      (await readLogFile()).match(/Using the native TypeScript checker/g),
    ).to.have.lengthOf(1);
    expect(outcomes(native)).to.have.deep.members(outcomes(classic));
  });
});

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
