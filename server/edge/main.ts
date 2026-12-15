/**
 * Portable edge entry: one module that runs anywhere with a `Deno.serve`-style
 * fetch (the local dev server, Deno Deploy, Deno on a box).
 *
 * Cloudflare Workers is the documented host for the judge-facing build
 * (`src/index.ts`); Deno Deploy closed to new projects in 2026. This entry
 * exists because local development runs exactly this bundle under Node, which
 * keeps one code path for routes, KV and the watcher.
 *
 * The KV adapter below is the only host-specific line: it maps the app's
 * three-method KV surface onto `Deno.openKv`.
 */
import { app, runWatcher } from '../src/app'
import type { Env, KVStore } from '../src/env'

const kv = await Deno.openKv()

const WATCH: KVStore = {
  async get<T>(key: string): Promise<T | null> {
    const entry = await kv.get<T>([key])
    return entry.value ?? null
  },
  async put(key, value, options) {
    // Cloudflare KV's floor is 60 s. The shim used to allow 30, which let a TTL
    // that 502s every portfolio request in production pass locally.
    const expireIn = options?.expirationTtl ? Math.max(60, options.expirationTtl) * 1000 : undefined
    await kv.set([key], JSON.parse(value), expireIn ? { expireIn } : {})
  },
  async list(options) {
    const prefix = options?.prefix ?? ''
    const names: string[] = []
    for await (const entry of kv.list({ prefix: [] })) {
      const name = String(entry.key[0] ?? '')
      if (name.startsWith(prefix)) names.push(name)
    }
    const limit = options?.limit ?? 1000
    return { keys: names.slice(0, limit).map((name) => ({ name })), list_complete: names.length <= limit }
  },
  async delete(key) {
    await kv.delete([key])
  },
}

function readEnv(): Env {
  return {
    CG_KEY: Deno.env.get('CG_KEY') ?? '',
    CG_BASE: Deno.env.get('CG_BASE'),
    CG_KEY_HEADER: Deno.env.get('CG_KEY_HEADER'),
    SOLANA_RPC_URL: Deno.env.get('SOLANA_RPC_URL'),
    ALLOWED_ORIGINS: Deno.env.get('ALLOWED_ORIGINS'),
    PUSH_ENABLED: Deno.env.get('PUSH_ENABLED'),
    PUSH_SECRET: Deno.env.get('PUSH_SECRET'),
    EXPO_PUSH_URL: Deno.env.get('EXPO_PUSH_URL'),
    WATCH,
  }
}

Deno.cron('reprice armed exit plans', '*/5 * * * *', async () => {
  await runWatcher(readEnv())
})

Deno.serve((request) => app.fetch(request, readEnv()))
