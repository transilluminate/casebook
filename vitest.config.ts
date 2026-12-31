import { defineConfig } from 'vitest/config';

export default defineConfig({
  // As vite.config.ts has it: casebook-core comes as source, outside this project's tsconfig.
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  test: {
    include: ['tests/**/*.test.ts'],
    // Many tests check a whole copy of the content: about a second each, and several on a busy or older computer.
    testTimeout: 60_000,
  },
});
