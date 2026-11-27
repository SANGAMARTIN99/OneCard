import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    // Pure-logic tests only: the store, the event queue, and the transports.
    include: ['tests/**/*.test.ts'],
  },
});
