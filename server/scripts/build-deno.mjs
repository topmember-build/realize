/**
 * Bundles the Deno Deploy entry into one file.
 *
 * Deno Deploy resolves relative imports without extensions only with sloppy
 * imports enabled, and the shared model is written for Metro/npm. Bundling
 * here means the deployed artifact is a single self-contained module with no
 * import graph to resolve, and every host keeps the same source of truth.
 *
 *   npm run build:deno   ->  server/.deploy/main.mjs
 */
import { build } from 'esbuild'

await build({
  entryPoints: ['deno/main.ts'],
  outfile: '.deploy/main.mjs',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  legalComments: 'none',
  logLevel: 'info',
})
