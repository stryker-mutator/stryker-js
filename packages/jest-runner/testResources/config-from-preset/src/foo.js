// Hand-instrumented: mutant 1 changes the export from 42 to 0
if (process.env.__STRYKER_ACTIVE_MUTANT__ === '1') {
  module.exports = 0;
} else {
  module.exports = 42;
}
