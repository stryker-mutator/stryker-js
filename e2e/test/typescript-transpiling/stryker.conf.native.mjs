import config from './stryker.conf.mjs';

export default {
  ...config,
  plugins: [
    import.meta.resolve('@stryker-mutator/mocha-runner'),
    import.meta.resolve('@stryker-mutator/typescript-checker'),
  ],
  jsonReporter: { fileName: 'reports/mutation/mutation-native.json' },
  htmlReporter: { fileName: 'reports/mutation/mutation-native.html' },
};
