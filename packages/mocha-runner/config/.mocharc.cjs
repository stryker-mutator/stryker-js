// Not in the package root: Mocha 12 picks an ancestor `.mocharc.cjs` over a nearer config file,
// which breaks the `testResources` fixtures. See https://github.com/mochajs/mocha/issues/6395
// Move back after a fix lands, and remove the explicit config passing
// in packages/mocha-runner/package.json and packages/mocha-runner/stryker.conf.js
// and the ignore in packages/mocha-runner/config/.mocharc.cjs
module.exports = {
  require: 'dist/test/setup.js',
  timeout: 10000,
  forbidOnly: Boolean(process.env.CI),
};
