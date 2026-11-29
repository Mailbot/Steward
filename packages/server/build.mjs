// Bundles the server into one file, dist/server.mjs, which Node runs with nothing beside it but the
// themes and the built app. Run from this folder: npm run build.

import { build } from 'esbuild';

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/server.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  legalComments: 'none',
  logLevel: 'info',
  // yaml is written as CommonJS, and asks for Node's own modules with require().
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
