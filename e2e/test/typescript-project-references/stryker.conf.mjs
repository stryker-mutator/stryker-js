export default {
  packageManager: 'npm',
  disableTypeChecks: true,
  testRunner: 'mocha',
  concurrency: 1,
  coverageAnalysis: 'perTest',
  reporters: ['json', 'html', 'progress', 'clear-text'],
  checkers: ['typescript'],
  // The classic checker, using the default `typescript` package (TypeScript 6).
  typescriptChecker: { typescriptModule: 'typescript' },
  fileLogLevel: 'info',
  buildCommand: 'npm run build',
  plugins: [
    '@stryker-mutator/mocha-runner',
    '@stryker-mutator/typescript-checker',
  ],
};
