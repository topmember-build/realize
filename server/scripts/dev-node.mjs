/**
 * Local proxy server: the exact bundle Deno Deploy runs, on plain Node.
 *
 *   npm run build:deno && npm run dev     ->  http://localhost:8787
 *
 * `wrangler dev` is not required (and is painful on a slow network); the Deno
 * cron does not run here, which is fine because alerts are only re-priced in
 * production.
 */
import { createServer } from 'node:http'
import { loadBundle, readDevVars, toNodeListener } from './deno-shim.mjs'

const vars = { ...readDevVars(), ...process.env }
const port = Number(process.env.PORT ?? 8787)

if (!vars.CG_KEY) {
  console.warn('CG_KEY is empty: /v1/token and /v1/portfolio will fail. Put it in server/.dev.vars.')
}

const handler = await loadBundle({ vars })
createServer(toNodeListener(handler)).listen(port, () => {
  console.log(`realize proxy (bundled, Deno-compatible) on http://localhost:${port}`)
  console.log(`health: http://localhost:${port}/health`)
})
