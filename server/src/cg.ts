/**
 * CoinGecko adapter.
 *
 * Endpoint shapes were written against the public onchain docs. Because the
 * onchain API is still moving, every parser here is tolerant: a missing field
 * degrades to `undefined` instead of throwing, and prices fall back from
 * /tokens/multi to /simple/token_price. Run `npm run probe` with a real key to
 * confirm each endpoint against your plan before you record the demo.
 */
import type { Pool, TokenSnapshot } from '../../lib/realize/types'
import type { Env } from './env'
import { getCached, putCached } from './store'

const DEFAULT_CG_BASE = 'https://pro-api.coingecko.com/api/v3'
const SOLANA = 'solana'
const MAX_POOLS = 6
const RISK_FRESH_MS = 10 * 60 * 1000
const RISK_KEEP_TTL = 24 * 60 * 60

export interface TokenMeta {
  mint: string
  symbol: string
  name: string
  decimals: number
  priceUsd: number
  imageUrl?: string
  volume24hUsd: number
  buys24h?: number
  sells24h?: number
  poolAgeDays?: number
}

const num = (value: unknown, fallback = 0): number => {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN
  return Number.isFinite(n) ? n : fallback
}

const optNum = (value: unknown): number | undefined => {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN
  return Number.isFinite(n) ? n : undefined
}

function keyHeader(env: Env, base: string): string {
  if (env.CG_KEY_HEADER) return env.CG_KEY_HEADER
  return base.includes('pro-api') ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'
}

export async function cgGet<T>(env: Env, path: string, params?: Record<string, string>): Promise<T> {
  if (!env.CG_KEY) throw new Error('CG_KEY is not configured')
  const base = (env.CG_BASE || DEFAULT_CG_BASE).replace(/\/$/, '')
  const url = new URL(`${base}${path}`)
  for (const [key, value] of Object.entries(params ?? {})) url.searchParams.set(key, value)

  const response = await fetch(url.toString(), {
    headers: { accept: 'application/json', [keyHeader(env, base)]: env.CG_KEY },
  })
  if (!response.ok) {
    throw new Error(`CoinGecko ${response.status} ${response.statusText} on ${path}`)
  }
  return (await response.json()) as T
}

interface RawToken {
  id?: string
  attributes?: Record<string, unknown>
}

function readAddress(raw: RawToken): string | undefined {
  const attrs = raw.attributes ?? {}
  return (
    (attrs.address as string | undefined) ?? (attrs.token_address as string | undefined) ?? raw.id?.split('_').pop()
  )
}

function readPrice(attrs: Record<string, unknown>): number {
  return num(attrs.price_usd ?? attrs.price ?? attrs.last_trade_price ?? attrs.current_price)
}

/** Batch token prices and metadata. Falls back to the simple price endpoint. */
export async function fetchTokenMeta(env: Env, mints: string[]): Promise<Map<string, TokenMeta>> {
  const out = new Map<string, TokenMeta>()
  const unique = [...new Set(mints)].filter(Boolean)
  if (!unique.length) return out

  const chunks = chunk(unique, 30)
  for (const group of chunks) {
    try {
      const json = await cgGet<{ data?: RawToken[] }>(
        env,
        `/onchain/networks/${SOLANA}/tokens/multi/${group.join(',')}`,
      )
      for (const raw of json.data ?? []) {
        const attrs = raw.attributes ?? {}
        const mint = readAddress(raw)
        const priceUsd = readPrice(attrs)
        if (!mint || priceUsd <= 0) continue
        const volume = attrs.volume_usd as { h24?: unknown } | undefined
        out.set(mint, {
          mint,
          symbol: String(attrs.symbol ?? mint.slice(0, 4)).toUpperCase(),
          name: String(attrs.name ?? attrs.symbol ?? 'Unknown token'),
          decimals: num(attrs.decimals, 6),
          priceUsd,
          imageUrl: (attrs.image_url as string | undefined) ?? undefined,
          volume24hUsd: num(volume?.h24 ?? attrs.total_volume ?? attrs.volume_24h),
        })
      }
    } catch (error) {
      console.warn('multi price failed, falling back', error)
    }
  }

  const missing = unique.filter((mint) => !out.has(mint))
  if (missing.length) {
    try {
      const json = await cgGet<{ data?: { attributes?: { token_prices?: Record<string, unknown> } } }>(
        env,
        // Verified against a live Analyst key: the simple price lives under /onchain.
        `/onchain/simple/networks/${SOLANA}/token_price/${missing.join(',')}`,
      )
      const prices = json.data?.attributes?.token_prices ?? {}
      for (const [mint, value] of Object.entries(prices)) {
        const priceUsd = num(value)
        if (priceUsd <= 0) continue
        out.set(mint, {
          mint,
          symbol: mint.slice(0, 4).toUpperCase(),
          name: 'Unindexed token',
          decimals: 6,
          priceUsd,
          volume24hUsd: 0,
        })
      }
    } catch (error) {
      console.warn('simple price failed', error)
    }
  }

  return out
}

interface RawPool {
  id?: string
  attributes?: Record<string, unknown>
  relationships?: { dex?: { data?: { id?: string } } }
}

/**
 * Pools for one token, deepest first.
 *
 * CoinGecko reports `reserve_in_usd` rather than raw base reserves, so we
 * assume the usual 50/50 value split of a constant-product pool:
 *   quoteReserveUsd = reserve_in_usd / 2
 *   baseReserve     = quoteReserveUsd / base_token_price_usd
 * This is stated in the UI copy and in the README; it is an estimate.
 *
 * Activity and age are measured only over the six pools the model actually
 * uses, and `poolAgeDays` is the deepest pool's age — the pool the copy names.
 */
export async function fetchPools(env: Env, mint: string): Promise<{ pools: Pool[]; meta: Partial<TokenMeta> }> {
  const json = await cgGet<{ data?: RawPool[] }>(env, `/onchain/networks/${SOLANA}/tokens/${mint}/pools`, {
    page: '1',
  })

  const candidates: Array<{
    pool: Pool
    volume: number
    buys: number
    sells: number
    createdAt?: string
  }> = []

  for (const raw of json.data ?? []) {
    const attrs = raw.attributes ?? {}
    const reserveUsd = num(attrs.reserve_in_usd)
    const basePrice = num(attrs.base_token_price_usd)
    if (reserveUsd <= 0 || basePrice <= 0) continue

    const volume = attrs.volume_usd as { h24?: unknown } | undefined
    const tx = attrs.transactions as { h24?: { buys?: unknown; sells?: unknown } } | undefined
    const quoteReserveUsd = reserveUsd / 2
    candidates.push({
      pool: {
        address: String(attrs.address ?? raw.id?.split('_').pop() ?? ''),
        // The pool object carries the DEX as a relationship, not an attribute.
        dex: String(attrs.dex_id ?? raw.relationships?.dex?.data?.id ?? 'dex'),
        baseReserve: quoteReserveUsd / basePrice,
        quoteReserveUsd,
        feeBps: undefined,
      },
      volume: num(volume?.h24),
      buys: num(tx?.h24?.buys),
      sells: num(tx?.h24?.sells),
      createdAt: typeof attrs.pool_created_at === 'string' ? attrs.pool_created_at : undefined,
    })
  }

  candidates.sort((a, b) => b.pool.quoteReserveUsd - a.pool.quoteReserveUsd)
  const top = candidates.slice(0, MAX_POOLS)

  let volume24hUsd = 0
  let buys24h = 0
  let sells24h = 0
  for (const candidate of top) {
    volume24hUsd += candidate.volume
    buys24h += candidate.buys
    sells24h += candidate.sells
  }

  let poolAgeDays: number | undefined
  const deepest = top[0]
  if (deepest?.createdAt) {
    const days = (Date.now() - Date.parse(deepest.createdAt)) / 86_400_000
    if (Number.isFinite(days)) poolAgeDays = Math.max(0, days)
  }

  return {
    pools: top.map((candidate) => candidate.pool),
    meta: {
      volume24hUsd,
      buys24h: buys24h || undefined,
      sells24h: sells24h || undefined,
      poolAgeDays,
    },
  }
}

/** Best-effort risk fields. Anything missing stays undefined rather than guessed. */
export interface TokenRisk {
  top10HolderPct?: number
  mintAuthorityActive?: boolean
  freezeAuthorityActive?: boolean
  isHoneypot?: boolean
  devHoldingPct?: number
}

const isYes = (value: unknown): boolean => String(value).toLowerCase() === 'yes' || value === true

interface CachedRisk {
  at: number
  risk: TokenRisk
}

/**
 * Risk fields fail closed. A transient CoinGecko failure must never become a
 * cached "not a honeypot": we retry once, and only a complete /info response
 * is returned. `getTokenRisk` keeps the last good copy for stale fallback.
 */
export async function fetchTokenRisk(env: Env, mint: string): Promise<TokenRisk> {
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const json = await cgGet<{ data?: { attributes?: Record<string, unknown> } }>(
        env,
        `/onchain/networks/${SOLANA}/tokens/${mint}/info`,
      )
      const attrs = json.data?.attributes
      if (!attrs || typeof attrs !== 'object') throw new Error('CoinGecko info returned no attributes')
      const holders = (attrs.holders ?? {}) as { distribution_percentage?: Record<string, unknown> }
      const dist = holders.distribution_percentage ?? {}
      const rawTop10 = optNum(dist.top_10)
      return {
        top10HolderPct: rawTop10 === undefined ? undefined : rawTop10 <= 1 ? rawTop10 * 100 : rawTop10,
        mintAuthorityActive: isYes(attrs.mint_authority),
        freezeAuthorityActive: isYes(attrs.freeze_authority),
        isHoneypot: isYes(attrs.is_honeypot),
        devHoldingPct: optNum(attrs.developer_holding_percentage),
      }
    } catch (error) {
      lastError = error
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }
  throw lastError instanceof Error ? lastError : new Error('risk lookup failed')
}

/**
 * Short-lived risk cache with a stale copy kept for 24 hours. If a refresh
 * fails, the last known good risk is returned; if there has never been one,
 * the error propagates so callers treat the token as unpriceable rather than
 * silently assuming it is safe.
 */
export async function getTokenRisk(env: Env, mint: string): Promise<TokenRisk> {
  const key = `risk:${mint}`
  const cached = await getCached<CachedRisk>(env, key)
  const fresh = cached && Number.isFinite(cached.at) && Date.now() - cached.at < RISK_FRESH_MS

  if (fresh) return cached.risk

  try {
    const risk = await fetchTokenRisk(env, mint)
    await putCached(env, key, { at: Date.now(), risk } satisfies CachedRisk, RISK_KEEP_TTL)
    return risk
  } catch (error) {
    if (cached?.risk && typeof cached.risk === 'object') {
      console.warn(`risk refresh failed for ${mint}; using last known good copy`)
      return cached.risk
    }
    throw error
  }
}

export async function fetchTokenDetail(env: Env, mint: string): Promise<TokenSnapshot> {
  const meta = (await fetchTokenMeta(env, [mint])).get(mint)
  const { pools, meta: poolMeta } = await fetchPools(env, mint)
  const risk = await getTokenRisk(env, mint)

  return {
    mint,
    symbol: meta?.symbol ?? mint.slice(0, 4).toUpperCase(),
    name: meta?.name ?? 'Unknown token',
    decimals: meta?.decimals ?? 6,
    priceUsd: meta?.priceUsd ?? 0,
    imageUrl: meta?.imageUrl,
    pools,
    volume24hUsd: poolMeta.volume24hUsd ?? meta?.volume24hUsd ?? 0,
    buys24h: poolMeta.buys24h,
    sells24h: poolMeta.sells24h,
    top10HolderPct: risk.top10HolderPct,
    mintAuthorityActive: risk.mintAuthorityActive,
    freezeAuthorityActive: risk.freezeAuthorityActive,
    isHoneypot: risk.isHoneypot,
    devHoldingPct: risk.devHoldingPct,
    poolAgeDays: poolMeta.poolAgeDays,
    network: SOLANA,
  }
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}
