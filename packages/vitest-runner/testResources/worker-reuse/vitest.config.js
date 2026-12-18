import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/*.spec.ts'],
    isolate: false,
    setupFiles: ['vitest.setup.ts'],
  },
});
