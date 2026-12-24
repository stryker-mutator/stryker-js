import { expect, it } from 'vitest';
import { increment } from '../counter.js';

it('counter should start at zero', () => {
  expect(increment()).toBe(1);
});
