test('should run in the jsdom environment from <rootDir>', () => {
  expect(typeof document).toEqual('object');
});
