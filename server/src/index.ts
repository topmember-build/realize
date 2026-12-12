import { app, runWatcher } from './app'
import type { Env } from './env'

/**
 * Cloudflare Workers entry, the documented deploy target. The routes and the
 * watcher live in `app.ts`; `server/edge/main.ts` mounts the same code on any
 * Deno-style runtime, which is also what `npm run dev` runs locally.
 */
export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runWatcher(env))
  },
}
