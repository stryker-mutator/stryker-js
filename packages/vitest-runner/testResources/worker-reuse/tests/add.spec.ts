import { expect, it } from 'vitest';
import { add } from '../math.js';

it('add should add two numbers', () => {
  expect(add(2, 5)).toBe(7);
});
