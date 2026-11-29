import { defineConfig } from 'vite';

// Relative paths: the same build is served by the server (at /) and packed into an .ehpk for the
// Even app (opened from its own files). Its tests run from the workspace's vitest.config.ts.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    // `npm run dev` beside a server on :8090: its API through Vite.
    proxy: { '/api': 'http://127.0.0.1:8090' },
  },
});
