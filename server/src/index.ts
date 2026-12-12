import { app, runWatcher } from './app'
import type { Env } from './env'

/**
 * Cloudflare Workers entry. The routes and the watcher live in `app.ts` so the
 * same code can also run on Deno Deploy (`server/deno/main.ts`).
 */
export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runWatcher(env))
  },
}
