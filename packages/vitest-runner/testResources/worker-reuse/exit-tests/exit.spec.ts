import { it } from 'vitest';

it('exit should not exit the worker', () => {
  process.exit(3);
});
