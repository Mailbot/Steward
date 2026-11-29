// One test run for the whole workspace: every package's tests and the tools'.

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'tools/test/**/*.test.ts'],
    environment: 'node',
  },
});
