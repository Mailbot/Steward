// One test run for the whole workspace: every package's tests and the tools'.

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'tools/test/**/*.test.ts'],
    environment: 'node',
    // Some tests start a server or run the plugin's hook as its own process. On a busy or slow
    // machine they can take a few seconds more than Vitest's defaults (5 s a test, 10 s a hook).
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
