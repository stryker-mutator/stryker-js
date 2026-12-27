import config from './stryker.conf.mjs';

export default {
  ...config,
  // The native checker, using TypeScript 7 installed under an npm alias.
  typescriptChecker: { typescriptModule: '@typescript/native' },
  jsonReporter: { fileName: 'reports/mutation/mutation-ts7.json' },
  htmlReporter: { fileName: 'reports/mutation/mutation-ts7.html' },
};
