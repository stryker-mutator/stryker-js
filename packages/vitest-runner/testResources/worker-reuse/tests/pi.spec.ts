import { expect, it } from 'vitest';
import { pi } from '../math.js';

it('pi should be 3.14', () => {
  expect(pi).toBe(3.14);
});
