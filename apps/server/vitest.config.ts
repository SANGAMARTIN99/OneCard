import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Real sockets + real timers for the integration suite.
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
