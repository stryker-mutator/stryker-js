import { beforeEach, describe, expect, it } from 'vitest';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('slow test', () => {
  it('should pass after 200ms', async () => {
    await wait(200);
    expect(true).toBe(true);
  });
});

describe('slow hook', () => {
  beforeEach(() => wait(200));

  it('should pass after a beforeEach of 200ms', () => {
    expect(true).toBe(true);
  });
});
