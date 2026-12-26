import config from './stryker.conf.mjs';

export default {
  ...config,
  // Use the project's default TypeScript 7 installation with the same plugin.
  typescriptChecker: {},
  jsonReporter: { fileName: 'reports/mutation/mutation-native.json' },
  htmlReporter: { fileName: 'reports/mutation/mutation-native.html' },
};
