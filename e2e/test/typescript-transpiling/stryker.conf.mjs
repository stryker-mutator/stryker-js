import { createRequire } from 'node:module';

// The parent workspace injects the checker with its classic TypeScript peer.
const fromE2e = createRequire(new URL('../../package.json', import.meta.url));

export default {
  packageManager: 'npm',
  disableTypeChecks: true,
  testRunner: 'mocha',
  concurrency: 1,
  coverageAnalysis: 'perTest',
  reporters: ['json', 'html', 'progress', 'clear-text'],
  checkers: ['typescript'],
  tsconfigFile: 'tsconfig.json',
  fileLogLevel: 'warn',
  buildCommand: 'npm run build',
  mutator: { legacyDecorators: false },
  plugins: [
    import.meta.resolve('@stryker-mutator/mocha-runner'),
    fromE2e.resolve('@stryker-mutator/typescript-checker'),
  ],
};
