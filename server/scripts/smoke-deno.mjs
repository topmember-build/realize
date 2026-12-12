/**
 * Runs the bundled Deno artifact under Node with a tiny Deno shim.
 *
 * This exists because Deno is not installed on the build machine, but the
 * deploy artifact must be proven before it reaches judges. It exercises the
 * real bundle: the KV adapter, the Hono routes, the CoinGecko calls and the
 * pricing model.
 *
 *   node scripts/build-deno.mjs
 *   node scripts/smoke-deno.mjs
 */
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'

const vars = {}
for (const line of readFileSync('.dev.vars', 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
  if (match) vars[match[1]] = match[2]
}

const memory = new Map()
let handler

globalThis.Deno = {
  env: { get: (key) => vars[key] },
  openKv: async () => ({
    get: async ([key]) => ({ value: memory.get(key) }),
    set: async ([key], value) => void memory.set(key, value),
    delete: async ([key]) => void memory.delete(key),
  }),
  cron: () => {},
  serve: (next) => {
    handler = next
  },
}

await import('../.deploy/main.mjs')
if (!handler) throw new Error('bundle did not call Deno.serve')

const server = createServer(async (req, res) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const request = new Request(`http://localhost${req.url}`, {
    method: req.method,
    headers: req.headers,
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  })
  const response = await handler(request)
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
})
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
