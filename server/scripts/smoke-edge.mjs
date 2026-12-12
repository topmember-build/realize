/**
 * Proves the edge artifact without Deno or Wrangler installed.
 *
 *   npm run smoke:edge
 *
 * Builds the bundle, serves it through the same shim `npm run dev` uses, and
 * makes real requests: health, a live token, watch create and list.
 */
import { createServer } from 'node:http'
import { loadBundle, readDevVars, toNodeListener } from './edge-shim.mjs'

const { handler } = await loadBundle({ vars: readDevVars() })
const server = createServer(toNodeListener(handler))
await new Promise((resolve) => server.listen(8787, resolve))

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const health = await fetch('http://localhost:8787/health').then((r) => r.json())
console.log('health:', health)

const token = await fetch(`http://localhost:8787/v1/token/${BONK}`).then((r) => r.json())
console.log('token:', {
  symbol: token.symbol,
  priceUsd: token.priceUsd,
  pools: token.pools?.length,
  volume24hUsd: token.volume24hUsd,
  top10: token.top10HolderPct,
  honeypot: token.isHoneypot,
  network: token.network,
})

const wallet = '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1'
const watch = await fetch('http://localhost:8787/v1/watch', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ wallet, mint: BONK, symbol: 'BONK', targetRealUsd: 100, amount: 1000 }),
}).then((r) => r.json())
console.log('watch:', { id: typeof watch.id, symbol: watch.symbol, targetRealUsd: watch.targetRealUsd })

const watches = await fetch(`http://localhost:8787/v1/watches?wallet=${wallet}`).then((r) => r.json())
console.log('watches:', watches.length)

server.close()
