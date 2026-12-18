const foo = require('../src/foo.js');

test('foo should be 42', () => {
  expect(foo).toEqual(42);
});

test('should run in the jsdom environment from the preset', () => {
  expect(typeof document).toEqual('object');
});
