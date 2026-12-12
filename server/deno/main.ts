/**
 * Deno Deploy entry.
 *
 * Deno Deploy is the recommended host for the judge-facing build: it is free,
 * always on, gives an HTTPS URL, and supplies both a KV store and cron, so the
 * proxy needs no database or scheduler of its own.
 *
 * Deploy: connect the GitHub repo in the Deno Deploy dashboard, set the entry
 * point to `server/deno/main.ts`, and add CG_KEY (plus the optional vars from
 * `.dev.vars.example`) as environment variables.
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
    const expireIn = options?.expirationTtl ? Math.max(30, options.expirationTtl) * 1000 : undefined
    await kv.set([key], JSON.parse(value), expireIn ? { expireIn } : {})
  },
}

function readEnv(): Env {
  return {
    CG_KEY: Deno.env.get('CG_KEY') ?? '',
    CG_BASE: Deno.env.get('CG_BASE'),
    CG_KEY_HEADER: Deno.env.get('CG_KEY_HEADER'),
    SOLANA_RPC_URL: Deno.env.get('SOLANA_RPC_URL'),
    PUSH_SECRET: Deno.env.get('PUSH_SECRET'),
    EXPO_PUSH_URL: Deno.env.get('EXPO_PUSH_URL'),
    WATCH,
  }
}

Deno.cron('reprice armed exit plans', '*/5 * * * *', async () => {
  await runWatcher(readEnv())
})

Deno.serve((request) => app.fetch(request, readEnv()))
