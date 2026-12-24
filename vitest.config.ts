import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // Many tests check a whole copy of the content: about a second each, and several on a busy or older computer.
    testTimeout: 60_000,
  },
});
