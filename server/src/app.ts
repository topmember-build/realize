import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { AlertRule } from '../../lib/realize/types'
import { usd } from '../../lib/realize/format'
import { sellProceeds } from '../../lib/realize/model'
import { buildPortfolio, buildToken } from './portfolio'
import { sendPush } from './push'
import { addPushToken, addWatch, getCached, listPushTokens, listWatches, putCached, saveWatches } from './store'
import type { Env } from './env'

/**
 * The whole HTTP surface, with no runtime-specific imports.
 *
 * `server/src/index.ts` mounts it on Cloudflare Workers; `server/edge/main.ts`
 * mounts the same app on any Deno-style runtime (and is what local dev runs).
 * Keeping the routes here means every host serves identical behaviour.
 */
export const app = new Hono<{ Bindings: Env }>()

app.use('*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'OPTIONS'] }))

const isAddress = (value: unknown): value is string =>
  typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)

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
    time: new Date().toISOString(),
  }),
)

app.get('/v1/portfolio', async (c) => {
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
    return c.json({ error: error instanceof Error ? error.message : 'portfolio failed' }, 502)
  }
})

app.get('/v1/token/:mint', async (c) => {
  const mint = c.req.param('mint')
  if (!isAddress(mint)) return c.json({ error: 'mint must be a base58 Solana address' }, 400)
  try {
    return c.json(await buildToken(c.env, mint))
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : 'token failed' }, 502)
  }
})

app.post('/v1/watch', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Partial<AlertRule> & { wallet?: string; mint?: string }
  if (!isAddress(body.wallet) || !isAddress(body.mint)) {
    return c.json({ error: 'wallet and mint are required' }, 400)
  }

  const rule: AlertRule = {
    id: crypto.randomUUID(),
    wallet: body.wallet,
    mint: body.mint,
    symbol: String(body.symbol ?? body.mint.slice(0, 4)).toUpperCase(),
    targetGapPct: typeof body.targetGapPct === 'number' ? body.targetGapPct : -0.25,
    targetRealUsd: typeof body.targetRealUsd === 'number' ? body.targetRealUsd : undefined,
    amount: typeof body.amount === 'number' ? body.amount : undefined,
    createdAt: new Date().toISOString(),
    armedSignature: body.armedSignature,
  }

  await addWatch(c.env, rule)
  return c.json(rule)
})

app.get('/v1/watches', async (c) => {
  const wallet = c.req.query('wallet')
  if (!isAddress(wallet)) return c.json({ error: 'wallet is required' }, 400)
  const rules = await listWatches(c.env)
  return c.json(rules.filter((rule) => rule.wallet === wallet))
})

app.post('/v1/push/register', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { wallet?: string; token?: string }
  if (!isAddress(body.wallet) || typeof body.token !== 'string') {
    return c.json({ error: 'wallet and token are required' }, 400)
  }
  if (c.env.PUSH_SECRET && c.req.header('x-realize-secret') !== c.env.PUSH_SECRET) {
    return c.json({ error: 'forbidden' }, 403)
  }
  await addPushToken(c.env, body.wallet, body.token)
  return c.json({ ok: true })
})

/**
 * Cron: re-price every armed plan and push when it triggers.
 * One push per rule per 6 hours, so a noisy pool cannot spam a phone.
 */
export async function runWatcher(env: Env): Promise<void> {
  const rules = await listWatches(env)
  if (!rules.length) return

  const now = Date.now()
  const due = rules.filter((rule) => {
    if (!rule.targetRealUsd || !rule.amount) return false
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

  let mutated = false
  for (const [mint, mintRules] of byMint) {
    try {
      const token = await buildToken(env, mint)
      for (const rule of mintRules) {
        const realizable = Math.min(sellProceeds(rule.amount ?? 0, token.pools), (rule.amount ?? 0) * token.priceUsd)
        if (realizable < (rule.targetRealUsd ?? Infinity)) continue

        const tokens = await listPushTokens(env, rule.wallet)
        await sendPush(env, tokens, {
          title: `${rule.symbol} exit opened`,
          body: `You can now exit for ${usd(realizable)} - your plan triggered at ${usd(rule.targetRealUsd ?? 0)}.`,
          data: { mint: rule.mint, url: `realize://token/${rule.mint}` },
        })
        rule.lastFiredAt = new Date().toISOString()
        mutated = true
      }
    } catch (error) {
      console.warn(`watcher failed for ${mint}`, error)
    }
  }

  if (mutated) await saveWatches(env, rules)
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
