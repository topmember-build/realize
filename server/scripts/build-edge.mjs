/**
 * Bundles the portable edge entry into one file.
 *
 * The entry imports the shared model without file extensions, which Metro and
 * npm resolve but a bare edge runtime does not. Bundling means the artifact has
 * no import graph to resolve and every runtime executes the same source of
 * truth that the Cloudflare Worker does.
 *
 *   npm run build:edge   ->  server/.edge/main.mjs
 */
import { build } from 'esbuild'

await build({
  entryPoints: ['edge/main.ts'],
  outfile: '.edge/main.mjs',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  legalComments: 'none',
  logLevel: 'info',
})
