export default {
  packageManager: 'npm',
  disableTypeChecks: true,
  testRunner: 'mocha',
  concurrency: 1,
  coverageAnalysis: 'perTest',
  reporters: ['json', 'html', 'progress', 'clear-text'],
  checkers: ['typescript'],
  typescriptChecker: { typescriptModule: 'typescript-classic' },
  tsconfigFile: 'tsconfig.json',
  fileLogLevel: 'info',
  buildCommand: 'npm run build',
  mutator: { legacyDecorators: false },
  plugins: [
    import.meta.resolve('@stryker-mutator/mocha-runner'),
    import.meta.resolve('@stryker-mutator/typescript-checker'),
  ],
};
