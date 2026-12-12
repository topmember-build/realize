/**
 * Local proxy server: the exact bundle the edge entry produces, on plain Node.
 *
 *   npm run dev     ->  http://localhost:8787
 *
 * `wrangler dev` is not required (and is painful on a slow network). The hosted
 * runtime fires the watcher on its own cron; here the same callback runs every
 * 30 seconds, so an armed plan can fire while you are looking at it.
 */
import { createServer } from 'node:http'
import { loadBundle, readDevVars, toNodeListener } from './edge-shim.mjs'

const vars = { ...readDevVars(), ...process.env }
const port = Number(process.env.PORT ?? 8787)
const watchEvery = Number(process.env.WATCH_INTERVAL_SECONDS ?? 30) * 1000

if (!vars.CG_KEY) {
  console.warn('CG_KEY is empty: /v1/token and /v1/portfolio will fail. Put it in server/.dev.vars.')
}

const { handler, crons } = await loadBundle({ vars })
createServer(toNodeListener(handler)).listen(port, () => {
  console.log(`realize proxy (bundled, edge-ready) on http://localhost:${port}`)
  console.log(`health: http://localhost:${port}/health`)
})

for (const cron of crons) {
  console.log(`watcher "${cron.name}" (${cron.schedule} in production) every ${watchEvery / 1000}s here`)
  const tick = () =>
    cron.task().catch((error) => console.error(`watcher "${cron.name}" failed:`, error?.message ?? error))
  setInterval(tick, watchEvery).unref()
}
