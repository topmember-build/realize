import { Hono, type Context } from 'hono'
import type { AlertRule } from '../../lib/realize/types'
import { usd } from '../../lib/realize/format'
import { realizePosition } from '../../lib/realize/model'
import { buildPortfolio, buildToken } from './portfolio'
import { sendPush } from './push'
import { addPushToken, addWatch, getCached, listPushTokens, listWatches, putCached, saveWatch } from './store'
import type { Env } from './env'

/**
 * The whole HTTP surface, with no runtime-specific imports.
 *
 * `server/src/index.ts` mounts it on Cloudflare Workers; `server/edge/main.ts`
 * mounts the same app on any Deno-style runtime (and is what local dev runs).
 * Keeping the routes here means every host serves identical behaviour.
 */
export const app = new Hono<{ Bindings: Env }>()

/**
 * Browser origins are opt-in. The native APK sends no Origin header, so
 * dropping the old wildcard does not affect it; local Expo web development is
 * allowed by default and deployed browser origins can be listed in
 * ALLOWED_ORIGINS.
 */
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
function allowedOrigin(env: Env, origin: string | undefined): string | undefined {
  if (!origin) return undefined
  if (LOCAL_ORIGIN.test(origin)) return origin
  const listed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
  return listed.includes(origin) ? origin : undefined
}

app.use('*', async (c, next) => {
  const origin = allowedOrigin(c.env, c.req.header('origin'))
  if (c.req.method === 'OPTIONS') {
    if (origin) {
      c.header('Access-Control-Allow-Origin', origin)
      c.header('Vary', 'Origin')
      c.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
      c.header('Access-Control-Allow-Headers', 'content-type')
      c.header('Access-Control-Max-Age', '600')
    }
    return c.body(null, 204)
  }

  await next()

  if (origin) {
    c.header('Access-Control-Allow-Origin', origin)
    c.header('Vary', 'Origin')
  }
  if (c.req.path.startsWith('/v1/')) c.header('Cache-Control', 'no-store')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'no-referrer')
})

app.onError((error, c) => {
  console.error('unhandled request error', error)
  return c.json({ error: 'internal error' }, 500)
})

const isAddress = (value: unknown): value is string =>
  typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)

/** Push is opt-in and still needs a shared secret. The v1.0.14 APK has neither. */
export const pushEnabled = (env: Env): boolean => env.PUSH_ENABLED === 'true' && Boolean(env.PUSH_SECRET)

/**
 * Best-effort per-isolate fixed window. It costs no KV writes (the free KV
 * tier allows only 1,000/day) and is deliberately generous because several
 * judges can share one NAT address. Limits are per minute.
 */
const rateWindows = new Map<string, { count: number; resetAt: number }>()

function rateLimit(c: Context<{ Bindings: Env }>, bucket: string, limit: number): Response | null {
  const now = Date.now()
  if (rateWindows.size > 4000) {
    for (const [key, value] of rateWindows) if (value.resetAt <= now) rateWindows.delete(key)
  }
  const ip = c.req.header('cf-connecting-ip') ?? 'local'
  const key = `${bucket}:${ip}`
  let window = rateWindows.get(key)
  if (!window || window.resetAt <= now) {
    window = { count: 0, resetAt: now + 60_000 }
    rateWindows.set(key, window)
  }
  window.count += 1
  if (window.count <= limit) return null
  c.header('Retry-After', String(Math.max(1, Math.ceil((window.resetAt - now) / 1000))))
  return c.json({ error: 'too many requests' }, 429)
}

type JsonResult = { ok: true; value: Record<string, unknown> } | { ok: false; status: 400 | 413; error: string }

async function readJsonBody(request: Request, maxBytes = 8192): Promise<JsonResult> {
  const text = await request.text()
  if (text.length > maxBytes) return { ok: false, status: 413, error: 'request body too large' }
  try {
    const parsed: unknown = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, status: 400, error: 'JSON object required' }
    }
    return { ok: true, value: parsed as Record<string, unknown> }
  } catch {
    return { ok: false, status: 400, error: 'invalid JSON body' }
  }
}

/**
 * Responses to the app never include the signed memo or the position size.
 * The v1.0.14 client only reads id, symbol, targetRealUsd and lastFiredAt;
 * amount stays server-side for re-pricing, and armedSignature is not stored.
 */
function publicRule(rule: AlertRule): AlertRule {
  return {
    id: rule.id,
    wallet: rule.wallet,
    mint: rule.mint,
    symbol: rule.symbol,
    targetGapPct: rule.targetGapPct,
    targetRealUsd: rule.targetRealUsd,
    createdAt: rule.createdAt,
    lastFiredAt: rule.lastFiredAt,
  }
}

/**
 * Where the RPC comes from, never the URL. An RPC URL carries its key in the
 * query string, and its host still says which provider the deployment pays for;
 * neither belongs in a public response. The states are enough for ops: a Worker
 * stuck on `public-default` will reject most wallet reads.
 */
function rpcState(url?: string): 'configured' | 'public-default' | 'invalid-url' {
  if (!url) return 'public-default'
  try {
    new URL(url)
    return 'configured'
  } catch {
    return 'invalid-url'
  }
}

/**
 * The bare URL is the first thing anyone pastes into a browser. Without a route
 * here Hono answers with a plain-text 404, which reads like the deployment is
 * down. Say what this is and where the real routes are instead.
 */
app.get('/', (c) =>
  c.json({
    service: 'Realize exit-value proxy',
    what: 'Prices a full exit from Solana long-tail tokens: constant-product sells into every pool CoinGecko indexes, deepest first, fee-adjusted.',
    try: [
      '/health',
      '/v1/token/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
      '/v1/portfolio?wallet=51yZyDSnec4xnUv7XLRVYcDyV4x3wUtzrDcRaYbmQU5j',
    ],
    app: 'https://github.com/topmember-build/realize',
    data: 'CoinGecko Onchain API (pro-api.coingecko.com), balances via Solana RPC',
    note: 'Estimates, not quotes. No CoinGecko credential is shipped in the app; it lives only on this Worker.',
  }),
)

/**
 * The release certificate is public, and wallets verify it with Digital Asset
 * Links. `identity.uri` in the app is this Worker's origin, so the file has to
 * be served from the same origin for a wallet to verify the app instead of
 * warning that the identity is unverified. The package and fingerprint must
 * match the APK exactly.
 */
const RELEASE_CERT_SHA256 =
  '3E:D4:BF:29:96:90:09:0E:1B:D3:55:A3:86:AA:39:AE:6C:73:5B:FB:3D:B1:69:97:E3:D0:F6:DA:98:92:29:FE'

app.get('/.well-known/assetlinks.json', (c) =>
  c.json([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'com.realize.mobile',
        sha256_cert_fingerprints: [RELEASE_CERT_SHA256],
      },
    },
  ]),
)

app.get('/health', (c) =>
  c.json({
    ok: true,
    coinGeckoKey: Boolean(c.env.CG_KEY),
    kv: Boolean(c.env.WATCH),
    rpc: rpcState(c.env.SOLANA_RPC_URL),
    push: pushEnabled(c.env),
    time: new Date().toISOString(),
  }),
)

app.get('/v1/portfolio', async (c) => {
  const limited = rateLimit(c, 'portfolio', 120)
  if (limited) return limited

  const wallet = c.req.query('wallet')
  if (!isAddress(wallet)) return c.json({ error: 'wallet must be a base58 Solana address' }, 400)
  const freshKey = `pf:${wallet}`
  const staleKey = `pf:stale:${wallet}`
  try {
    const cached = await getCached<Awaited<ReturnType<typeof buildPortfolio>>>(c.env, freshKey)
    if (cached) return c.json(cached)

    // A cold portfolio can take 27 s on the Worker. If a recent copy exists,
    // answer with it immediately and refresh behind the response rather than
    // making the reader wait; the payload's asOf makes the age visible in the
    // app, which labels a failed refresh as an offline copy.
    const stale = await getCached<Awaited<ReturnType<typeof buildPortfolio>>>(c.env, staleKey)
    if (stale) {
      const refresh = (async () => {
        const payload = await buildPortfolio(c.env, wallet)
        await Promise.all([putCached(c.env, freshKey, payload, 90), putCached(c.env, staleKey, payload, 24 * 60 * 60)])
      })().catch((error) => console.error('portfolio refresh failed', error))
      try {
        c.executionCtx.waitUntil(refresh)
      } catch {
        // The local Node shim has no ExecutionContext. The promise is already
        // running, so there is nothing else to await here.
        void refresh
      }
      c.header('x-realize-cache', 'stale')
      return c.json(stale)
    }

    const payload = await buildPortfolio(c.env, wallet)
    // 90 s: the app's staleTime is 45 s, and KV refuses anything under 60 s.
    await Promise.all([putCached(c.env, freshKey, payload, 90), putCached(c.env, staleKey, payload, 24 * 60 * 60)])
    return c.json(payload)
  } catch (error) {
    console.error('portfolio failed', error)
    return c.json({ error: 'portfolio unavailable' }, 502)
  }
})

app.get('/v1/token/:mint', async (c) => {
  const limited = rateLimit(c, 'token', 240)
  if (limited) return limited

  const mint = c.req.param('mint')
  if (!isAddress(mint)) return c.json({ error: 'mint must be a base58 Solana address' }, 400)
  try {
    return c.json(await buildToken(c.env, mint))
  } catch (error) {
    console.error('token failed', error)
    return c.json({ error: 'token unavailable' }, 502)
  }
})

app.post('/v1/watch', async (c) => {
  const limited = rateLimit(c, 'watch', 30)
  if (limited) return limited

  const parsed = await readJsonBody(c.req.raw)
  if (!parsed.ok) return c.json({ error: parsed.error }, parsed.status)
  const body = parsed.value

  if (!isAddress(body.wallet) || !isAddress(body.mint)) {
    return c.json({ error: 'wallet and mint are required' }, 400)
  }

  const gapRaw = body.targetGapPct ?? -0.25
  if (typeof gapRaw !== 'number' || !Number.isFinite(gapRaw) || gapRaw < -1 || gapRaw > 0) {
    return c.json({ error: 'targetGapPct must be a number between -1 and 0' }, 400)
  }

  let targetRealUsd: number | undefined
  if (body.targetRealUsd !== undefined && body.targetRealUsd !== null) {
    if (
      typeof body.targetRealUsd !== 'number' ||
      !Number.isFinite(body.targetRealUsd) ||
      body.targetRealUsd < 0 ||
      body.targetRealUsd > 1e15
    ) {
      return c.json({ error: 'targetRealUsd must be a finite number between 0 and 1e15' }, 400)
    }
    targetRealUsd = body.targetRealUsd
  }

  let amount: number | undefined
  if (body.amount !== undefined && body.amount !== null) {
    if (
      typeof body.amount !== 'number' ||
      !Number.isFinite(body.amount) ||
      body.amount <= 0 ||
      body.amount > Number.MAX_SAFE_INTEGER
    ) {
      return c.json({ error: 'amount must be a positive finite number' }, 400)
    }
    amount = body.amount
  }

  const symbol =
    String(body.symbol ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9._-]/g, '')
      .slice(0, 12) || body.mint.slice(0, 4).toUpperCase()

  const rule: AlertRule = {
    id: crypto.randomUUID(),
    wallet: body.wallet,
    mint: body.mint,
    symbol,
    targetGapPct: gapRaw,
    targetRealUsd,
    amount,
    createdAt: new Date().toISOString(),
  }

  await addWatch(c.env, rule)
  return c.json(publicRule(rule))
})

app.get('/v1/watches', async (c) => {
  const limited = rateLimit(c, 'watches', 180)
  if (limited) return limited

  const wallet = c.req.query('wallet')
  if (!isAddress(wallet)) return c.json({ error: 'wallet is required' }, 400)
  try {
    const rules = await listWatches(c.env)
    return c.json(rules.filter((rule) => rule.wallet === wallet).map(publicRule))
  } catch (error) {
    console.error('watches read failed', error)
    return c.json({ error: 'watches unavailable' }, 502)
  }
})

app.post('/v1/push/register', async (c) => {
  if (!pushEnabled(c.env) || c.req.header('x-realize-secret') !== c.env.PUSH_SECRET) {
    return c.json({ error: 'push registration is disabled' }, 403)
  }

  const limited = rateLimit(c, 'push', 20)
  if (limited) return limited

  const parsed = await readJsonBody(c.req.raw)
  if (!parsed.ok) return c.json({ error: parsed.error }, parsed.status)
  const body = parsed.value
  if (!isAddress(body.wallet) || typeof body.token !== 'string') {
    return c.json({ error: 'wallet and token are required' }, 400)
  }
  if (!/^(ExponentPushToken|ExpoPushToken)\[[^\]]{8,200}\]$/.test(body.token)) {
    return c.json({ error: 'invalid Expo push token' }, 400)
  }
  await addPushToken(c.env, body.wallet, body.token)
  return c.json({ ok: true })
})

/**
 * Cron: re-price every armed plan and mark it fired when it triggers.
 *
 * The trigger uses `realizePosition`, the same shared model the app runs, so
 * honeypots, empty pool lists, pool filtering and the paper-value cap cannot
 * disagree between the screen and the watcher. Push delivery is opt-in; with
 * it off the rule is still stamped with `lastFiredAt`, which is what the token
 * screen's poll reads. One fire per rule per 6 hours.
 */
export async function runWatcher(env: Env): Promise<void> {
  const rules = await listWatches(env)
  if (!rules.length) return

  const now = Date.now()
  const due = rules.filter((rule) => {
    if (typeof rule.amount !== 'number' || !Number.isFinite(rule.amount) || rule.amount <= 0) return false
    if (typeof rule.targetRealUsd !== 'number' || !Number.isFinite(rule.targetRealUsd) || rule.targetRealUsd < 0) {
      return false
    }
    if (rule.lastFiredAt && now - Date.parse(rule.lastFiredAt) < 6 * 60 * 60 * 1000) return false
    return true
  })
  if (!due.length) return

  const byMint = new Map<string, AlertRule[]>()
  for (const rule of due) {
    const list = byMint.get(rule.mint) ?? []
    list.push(rule)
    byMint.set(rule.mint, list)
  }

  const canPush = pushEnabled(env)
  for (const [mint, mintRules] of byMint) {
    try {
      const token = await buildToken(env, mint)
      for (const rule of mintRules) {
        if (typeof rule.amount !== 'number' || typeof rule.targetRealUsd !== 'number') continue

        const position = realizePosition({
          mint: token.mint,
          symbol: token.symbol,
          name: token.name,
          imageUrl: token.imageUrl,
          amount: rule.amount,
          token,
        })
        const realizable = position.realUsd
        if (!Number.isFinite(realizable) || realizable <= 0 || realizable < rule.targetRealUsd) continue

        if (canPush) {
          const tokens = await listPushTokens(env, rule.wallet)
          await sendPush(env, tokens, {
            title: `${rule.symbol} exit opened`,
            body: `You can now exit for ${usd(realizable)} - your plan triggered at ${usd(rule.targetRealUsd)}.`,
            data: { mint: rule.mint, url: `realize://token/${rule.mint}` },
          })
        }
        rule.lastFiredAt = new Date().toISOString()
        await saveWatch(env, rule)
      }
    } catch (error) {
      console.warn(`watcher failed for ${mint}`, error)
    }
  }
}

/** Unknown paths get a JSON hint, not a bare "404 Not Found" page. */
app.notFound((c) =>
  c.json(
    {
      error: 'no such route',
      path: new URL(c.req.url).pathname,
      see: ['/', '/health', '/v1/token/:mint', '/v1/portfolio?wallet=<address>'],
    },
    404,
  ),
)
