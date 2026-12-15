import type { Pool, PortfolioPayload, RawBalance, TokenSnapshot } from '../../lib/realize/types'
import { chunk, fetchPools, fetchTokenMeta, getTokenRisk } from './cg'
import type { Env } from './env'
import { getCached, putCached } from './store'
import { getMintFacts, getTokenBalances } from './solana'

/** How many positions we fully analyse per wallet. Keeps the demo under rate limits. */
const MAX_ANALYSED = 14
const TOKEN_TTL_SECONDS = 600

interface TokenDetailCache {
  pools: Pool[]
  volume24hUsd: number
  buys24h?: number
  sells24h?: number
  top10HolderPct?: number
  isHoneypot?: boolean
  devHoldingPct?: number
  poolAgeDays?: number
}

async function tokenDetails(env: Env, mint: string): Promise<TokenDetailCache> {
  // v2 invalidates entries cached before risk failures stopped producing {}.
  const cacheKey = `tok:v2:${mint}`
  const cached = await getCached<TokenDetailCache>(env, cacheKey)
  if (cached) return cached

  const { pools, meta } = await fetchPools(env, mint)
  const risk = await getTokenRisk(env, mint)
  const detail: TokenDetailCache = {
    pools,
    volume24hUsd: meta.volume24hUsd ?? 0,
    buys24h: meta.buys24h,
    sells24h: meta.sells24h,
    top10HolderPct: risk.top10HolderPct,
    isHoneypot: risk.isHoneypot,
    devHoldingPct: risk.devHoldingPct,
    poolAgeDays: meta.poolAgeDays,
  }
  await putCached(env, cacheKey, detail, TOKEN_TTL_SECONDS)
  return detail
}

/**
 * Everything the app needs to draw one wallet.
 *
 * The order matters: balances first, then prices, then only the positions that
 * are worth analysing get a pool lookup. A wallet full of dust costs one price
 * call, not fifty pool calls.
 */
export async function buildPortfolio(env: Env, wallet: string): Promise<PortfolioPayload> {
  const asOf = new Date().toISOString()
  const balances = await getTokenBalances(env, wallet)
  if (!balances.length) {
    return { wallet, asOf, balances: [], tokens: [] }
  }

  const metas = await fetchTokenMeta(
    env,
    balances.map((b) => b.mint),
  )

  const priced: Array<{
    balance: (typeof balances)[number]
    meta: NonNullable<ReturnType<typeof metas.get>>
    paperUsd: number
  }> = []
  for (const balance of balances) {
    const meta = metas.get(balance.mint)
    if (!meta) continue
    const paperUsd = balance.amount * meta.priceUsd
    if (paperUsd < 0.01) continue
    priced.push({ balance, meta, paperUsd })
  }
  priced.sort((a, b) => b.paperUsd - a.paperUsd)
  priced.splice(MAX_ANALYSED)

  if (!priced.length) {
    return { wallet, asOf, balances: [], tokens: [] }
  }

  const facts = await getMintFacts(
    env,
    priced.map((entry) => entry.balance.mint),
  )

  const tokens: TokenSnapshot[] = []
  // One round instead of three: a cold portfolio took 27.5 s in chunks of 5,
  // and the app waits on this before it can draw anything.
  for (const group of chunk(priced, MAX_ANALYSED)) {
    const details = await Promise.all(
      group.map(async (entry) => {
        // One retry: a rate-limited pool lookup must not turn into "this token
        // is worthless", which is what an empty pool list means to the model.
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            return { entry, detail: await tokenDetails(env, entry.balance.mint) }
          } catch (error) {
            if (attempt === 1) {
              console.warn(`token detail failed for ${entry.balance.mint}`, error)
            }
          }
        }
        return {
          entry,
          detail: { pools: [], volume24hUsd: 0 } satisfies TokenDetailCache,
        }
      }),
    )

    for (const { entry, detail } of details) {
      const { balance, meta } = entry
      const mintFacts = facts.get(balance.mint)
      tokens.push({
        mint: balance.mint,
        symbol: meta.symbol,
        name: meta.name,
        decimals: mintFacts?.decimals ?? meta.decimals ?? balance.decimals,
        priceUsd: meta.priceUsd,
        imageUrl: meta.imageUrl,
        pools: detail.pools,
        volume24hUsd: detail.volume24hUsd || meta.volume24hUsd,
        buys24h: detail.buys24h,
        sells24h: detail.sells24h,
        top10HolderPct: detail.top10HolderPct,
        mintAuthorityActive: mintFacts?.mintAuthorityActive,
        freezeAuthorityActive: mintFacts?.freezeAuthorityActive,
        isHoneypot: detail.isHoneypot,
        devHoldingPct: detail.devHoldingPct,
        poolAgeDays: detail.poolAgeDays,
        network: 'solana',
      })
    }
  }

  const analysed = new Set(tokens.map((t) => t.mint))
  const rawBalances: RawBalance[] = priced
    .filter((entry) => analysed.has(entry.balance.mint))
    .map((entry) => ({ mint: entry.balance.mint, amount: entry.balance.amount }))

  return { wallet, asOf, balances: rawBalances, tokens }
}

/** Single token, for the share-sheet path and the watcher. */
export async function buildToken(env: Env, mint: string): Promise<TokenSnapshot> {
  const meta = (await fetchTokenMeta(env, [mint])).get(mint)
  const detail = await tokenDetails(env, mint)
  const facts = (await getMintFacts(env, [mint])).get(mint)
  return {
    mint,
    symbol: meta?.symbol ?? mint.slice(0, 4).toUpperCase(),
    name: meta?.name ?? 'Unknown token',
    decimals: facts?.decimals ?? meta?.decimals ?? 6,
    priceUsd: meta?.priceUsd ?? 0,
    imageUrl: meta?.imageUrl,
    pools: detail.pools,
    volume24hUsd: detail.volume24hUsd,
    buys24h: detail.buys24h,
    sells24h: detail.sells24h,
    top10HolderPct: detail.top10HolderPct,
    mintAuthorityActive: facts?.mintAuthorityActive,
    freezeAuthorityActive: facts?.freezeAuthorityActive,
    isHoneypot: detail.isHoneypot,
    devHoldingPct: detail.devHoldingPct,
    poolAgeDays: detail.poolAgeDays,
    network: 'solana',
  }
}
