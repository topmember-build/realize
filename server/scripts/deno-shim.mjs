/**
 * Runs the bundle that Deno Deploy executes, under Node.
 *
 * Deno is not installed on the development machine and `wrangler dev` stalls
 * here, but the routes, KV adapter and CoinGecko calls still need a real HTTP
 * surface to develop against. This shim supplies the three Deno APIs the bundle
 * touches (env, KV, cron, serve) and returns its fetch handler.
 */
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function readDevVars(path = '.dev.vars') {
  const vars = {}
  if (!existsSync(path)) return vars
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (match) vars[match[1]] = match[2]
  }
  return vars
}

export async function loadBundle({ bundle = '.deploy/main.mjs', vars = {} } = {}) {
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

  await import(pathToFileURL(bundle).href)
  if (!handler) throw new Error(`${bundle} did not call Deno.serve`)
  return handler
}

/** Bridges node:http to the fetch handler the bundle exports. */
export function toNodeListener(handler) {
  return async (req, res) => {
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
  }
}
