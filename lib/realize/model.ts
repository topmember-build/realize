/**
 * The Realize model.
 *
 * The whole product rests on one claim: the price a wallet shows is not the
 * price you can exit at. For deep markets the two are the same, which is why
 * this app is about the long tail. We estimate a full exit with the standard
 * constant-product formula against the indexed pools that could absorb it,
 * then subtract fees.
 *
 * Everything here is a pure function of (balances, token snapshots), so the
 * same code runs in the app, in the proxy, and in the tests.
 */

import type {
  CurvePoint,
  Pool,
  Portfolio,
  PortfolioPayload,
  PositionRealization,
  RiskSignal,
  TokenSnapshot,
} from './types'

/** Uniswap-v2 style default. Overridden per pool when CoinGecko reports a fee. */
export const DEFAULT_FEE_BPS = 25
/** Never try to drain more than this fraction of a pool's base reserve. */
export const MAX_POOL_DRAIN = 0.999
/** Impact considered "safe" for the headline exit suggestion. */
export const SAFE_IMPACT = 0.02
/** Below this share of paper value, we say the exit is effectively stuck. */
export const STUCK_RATIO = 0.1

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const finite = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0)

/**
 * Proceeds from selling `amount` (whole tokens) into a set of pools.
 * Pools are used deepest-first, each with the constant product invariant
 *   out = quote * (sell * (1 - fee)) / (base + sell * (1 - fee))
 * and any remainder that no pool can absorb is simply unsold.
 */
export function sellProceeds(amount: number, pools: Pool[], feeBps = DEFAULT_FEE_BPS): number {
  const sellable = finite(amount)
  if (sellable === 0) return 0

  const ordered = pools
    .filter((p) => finite(p.baseReserve) > 0 && finite(p.quoteReserveUsd) > 0)
    .sort((a, b) => finite(b.quoteReserveUsd) - finite(a.quoteReserveUsd))

  let remaining = sellable
  let out = 0

  for (const pool of ordered) {
    if (remaining <= 0) break
    const fee = 1 - (pool.feeBps ?? feeBps) / 10_000
    const base = finite(pool.baseReserve)
    const quote = finite(pool.quoteReserveUsd)
    const sell = Math.min(remaining, base * MAX_POOL_DRAIN)
    const effective = sell * fee
    if (effective <= 0) continue
    out += (quote * effective) / (base + effective)
    remaining -= sell
  }

  return out
}

/** Total base reserve of the deepest pool, used for "you are X% of the pool". */
export function deepestPoolBase(pools: Pool[]): number {
  return pools.reduce((max, p) => Math.max(max, finite(p.baseReserve)), 0)
}

export function totalLiquidityUsd(pools: Pool[]): number {
  return pools.reduce((sum, p) => sum + finite(p.quoteReserveUsd), 0)
}

/** Paper (displayed) value vs realizable value for one position. */
export function realizePosition(input: {
  mint: string
  symbol: string
  name: string
  imageUrl?: string
  amount: number
  token: TokenSnapshot
}): PositionRealization {
  const { token } = input
  const amount = finite(input.amount)
  const priceUsd = finite(token.priceUsd)
  const paperUsd = amount * priceUsd
  const pools = token.pools ?? []
  const hasPools = pools.some((p) => finite(p.baseReserve) > 0 && finite(p.quoteReserveUsd) > 0)
  // CoinGecko flags a token as a honeypot when buys work and sells do not.
  // That is not slippage; it is a closed door.
  const blocked = token.isHoneypot === true

  const realUsd = blocked ? 0 : hasPools ? Math.min(sellProceeds(amount, pools), paperUsd) : 0
  const gapPct = paperUsd > 0 ? (realUsd - paperUsd) / paperUsd : 0
  const impactPct = paperUsd > 0 ? clamp(1 - realUsd / paperUsd, 0, 1) : 1

  const poolBase = deepestPoolBase(pools)
  const poolSharePct = poolBase > 0 ? (amount / poolBase) * 100 : 100
  const volumeSharePct = token.volume24hUsd > 0 ? (paperUsd / token.volume24hUsd) * 100 : undefined

  const safeExitPct = hasPools && !blocked ? maxExitUnderImpact(amount, pools, priceUsd) : 0
  const curve = hasPools && !blocked ? exitCurve(amount, pools, priceUsd) : []
  const signals = riskSignals({ token, amount, paperUsd, realUsd, poolSharePct, volumeSharePct, hasPools })

  return {
    mint: input.mint,
    symbol: input.symbol,
    name: input.name,
    imageUrl: input.imageUrl,
    amount,
    decimals: input.token.decimals,
    priceUsd,
    pools,
    paperUsd,
    realUsd,
    gapPct,
    impactPct,
    poolSharePct,
    volumeSharePct,
    safeExitPct,
    curve,
    signals,
    exitScore: token.isHoneypot === true ? 0 : exitScore(signals, gapPct),
    hasPools,
  }
}

/**
 * Sells in 1% steps and returns the proceeds curve used by the slider.
 * Also used to answer "how much can I sell before moving price 2%".
 */
export function exitCurve(amount: number, pools: Pool[], priceUsd: number): CurvePoint[] {
  const points: CurvePoint[] = []
  for (let step = 1; step <= 10; step++) {
    const pct = step / 10
    const usd = Math.min(sellProceeds(amount * pct, pools), amount * pct * finite(priceUsd))
    const notional = amount * pct * finite(priceUsd)
    points.push({ pct, usd, impactPct: notional > 0 ? 1 - usd / notional : 1 })
  }
  return points
}

/** Largest fraction of the position that can be sold with impact <= `maxImpact`. */
export function maxExitUnderImpact(amount: number, pools: Pool[], priceUsd: number, maxImpact = SAFE_IMPACT): number {
  const notionalFull = amount * finite(priceUsd)
  if (notionalFull <= 0 || !pools.length) return 0
  let best = 0
  for (let step = 1; step <= 100; step++) {
    const pct = step / 100
    const notional = notionalFull * pct
    const out = sellProceeds(amount * pct, pools)
    const impact = notional > 0 ? 1 - out / notional : 1
    if (impact <= maxImpact) best = pct
    else break
  }
  return best
}

export function riskSignals(input: {
  token: TokenSnapshot
  amount: number
  paperUsd: number
  realUsd: number
  poolSharePct: number
  volumeSharePct?: number
  hasPools: boolean
}): RiskSignal[] {
  const { token, paperUsd, realUsd, poolSharePct, volumeSharePct, hasPools } = input
  const signals: RiskSignal[] = []

  if (!hasPools) {
    signals.push({
      id: 'no-pools',
      severity: 'high',
      label: 'No indexed exit',
      detail:
        'No Solana pool we can find can absorb this token. On paper it is worth something; in practice there is nothing to sell into.',
    })
  } else if (token.isHoneypot !== true) {
    const ratio = paperUsd > 0 ? realUsd / paperUsd : 0
    if (ratio < 0.25) {
      signals.push({
        id: 'thin-liquidity',
        severity: 'high',
        label: 'Exit is 4x smaller than shown',
        detail: `Selling the whole position returns about ${Math.round(ratio * 100)}% of the displayed value. The pools are too shallow for this size.`,
      })
    } else if (ratio < 0.75) {
      signals.push({
        id: 'slippage',
        severity: 'medium',
        label: 'Large exit slippage',
        detail: `A full exit returns about ${Math.round(ratio * 100)}% of the displayed value.`,
      })
    }
  }

  if (hasPools && poolSharePct > 100) {
    signals.push({
      id: 'bigger-than-pool',
      severity: 'high',
      label: 'You are bigger than the pool',
      detail: `The position is ${Math.round(poolSharePct)}% of the deepest pool's reserves. You are most of the market.`,
    })
  } else if (hasPools && poolSharePct > 25) {
    signals.push({
      id: 'pool-share',
      severity: 'medium',
      label: 'You are a large share of the pool',
      detail: `The position is ${Math.round(poolSharePct)}% of the deepest pool's reserves.`,
    })
  }

  if (volumeSharePct !== undefined && volumeSharePct > 100) {
    signals.push({
      id: 'volume-share',
      severity: 'high',
      label: 'More than a day of volume',
      detail: `The position is ${Math.round(volumeSharePct)}% of the last 24h volume. Exiting takes days, not minutes.`,
    })
  } else if (volumeSharePct !== undefined && volumeSharePct > 25) {
    signals.push({
      id: 'volume-share-medium',
      severity: 'medium',
      label: 'Thin trading',
      detail: `The position is ${Math.round(volumeSharePct)}% of the last 24h volume.`,
    })
  }

  if (token.top10HolderPct !== undefined && token.top10HolderPct >= 70) {
    signals.push({
      id: 'holders',
      severity: 'high',
      label: 'Top 10 wallets hold most of it',
      detail: `${Math.round(token.top10HolderPct)}% of supply sits in ten wallets. If they sell first, you are the exit liquidity.`,
    })
  } else if (token.top10HolderPct !== undefined && token.top10HolderPct >= 45) {
    signals.push({
      id: 'holders-medium',
      severity: 'medium',
      label: 'Concentrated holders',
      detail: `${Math.round(token.top10HolderPct)}% of supply sits in ten wallets.`,
    })
  }

  if (token.mintAuthorityActive) {
    signals.push({
      id: 'mint-authority',
      severity: 'high',
      label: 'Mint authority is live',
      detail: 'The issuer can still create new tokens, diluting your position at any moment.',
    })
  }
  if (token.freezeAuthorityActive) {
    signals.push({
      id: 'freeze-authority',
      severity: 'high',
      label: 'Freeze authority is live',
      detail: 'The issuer can freeze your token accounts, which would block any exit.',
    })
  }
  if (token.isHoneypot === true) {
    signals.push({
      id: 'honeypot',
      severity: 'high',
      label: 'Flagged as a honeypot',
      detail: 'CoinGecko flags this token as one you can buy but not sell. The displayed price is not an exit.',
    })
  }
  if (token.devHoldingPct !== undefined && token.devHoldingPct >= 20) {
    signals.push({
      id: 'dev-holding',
      severity: 'medium',
      label: 'Deployer still holds supply',
      detail: `The deployer wallet holds about ${Math.round(token.devHoldingPct)}% of supply and can sell ahead of you.`,
    })
  }
  if (token.poolAgeDays !== undefined && token.poolAgeDays < 2) {
    signals.push({
      id: 'fresh-pool',
      severity: 'medium',
      label: 'Pool is brand new',
      detail: `The deepest pool is ${token.poolAgeDays < 1 ? 'less than a day' : `${Math.round(token.poolAgeDays)} days`} old. Early liquidity leaves quickly.`,
    })
  }
  if (token.buys24h !== undefined && token.sells24h !== undefined && token.buys24h + token.sells24h > 0) {
    const sellRatio = token.sells24h / Math.max(1, token.buys24h)
    if (sellRatio >= 2) {
      signals.push({
        id: 'sell-pressure',
        severity: 'medium',
        label: 'Sellers outnumber buyers',
        detail: `${token.sells24h} sells against ${token.buys24h} buys in the last 24h.`,
      })
    }
  }

  return signals
}

/** 0-100 confidence that an exit behaves like the quoted price. */
export function exitScore(signals: RiskSignal[], gapPct: number): number {
  const penalty = signals.reduce((sum, s) => sum + (s.severity === 'high' ? 26 : s.severity === 'medium' ? 11 : 4), 0)
  const gapPenalty = clamp(-gapPct, 0, 1) * 30
  return Math.round(clamp(100 - penalty - gapPenalty, 0, 100))
}

export function exitScoreLabel(score: number): { label: string; tone: 'real' | 'warn' | 'danger' } {
  if (score >= 80) return { label: 'Exit looks real', tone: 'real' }
  if (score >= 50) return { label: 'Exit is shakier than it looks', tone: 'warn' }
  return { label: 'Mostly a story', tone: 'danger' }
}

export function summarize(positions: PositionRealization[]): Portfolio['summary'] {
  const paperUsd = positions.reduce((sum, p) => sum + p.paperUsd, 0)
  const realUsd = positions.reduce((sum, p) => sum + p.realUsd, 0)
  return {
    paperUsd,
    realUsd,
    gapPct: paperUsd > 0 ? (realUsd - paperUsd) / paperUsd : 0,
    positionCount: positions.length,
    overstatedCount: positions.filter((p) => p.paperUsd > 0 && p.realUsd / p.paperUsd < 0.5).length,
    stuckUsd: positions
      .filter((p) => p.paperUsd > 0 && p.realUsd / p.paperUsd < STUCK_RATIO)
      .reduce((sum, p) => sum + p.paperUsd, 0),
  }
}

/** Build a portfolio from a proxy payload (or the bundled demo payload). */
export function realizePortfolio(payload: PortfolioPayload, source: Portfolio['source'] = 'live'): Portfolio {
  const tokens = new Map(payload.tokens.map((t) => [t.mint, t]))
  const positions = payload.balances
    .map((balance) => {
      const token = tokens.get(balance.mint)
      if (!token) return undefined
      return realizePosition({
        mint: balance.mint,
        symbol: token.symbol,
        name: token.name,
        imageUrl: token.imageUrl,
        amount: balance.amount,
        token,
      })
    })
    .filter((p): p is PositionRealization => Boolean(p))
    .filter((p) => p.paperUsd >= 0.01)
    .sort((a, b) => a.gapPct - b.gapPct || b.paperUsd - a.paperUsd)

  return {
    wallet: payload.wallet,
    label: payload.label,
    asOf: payload.asOf,
    source,
    positions,
    summary: summarize(positions),
  }
}

/** Proceeds for an arbitrary fraction, used by the slider. */
export function proceedsAt(
  position: Pick<PositionRealization, 'amount' | 'priceUsd' | 'curve'>,
  fraction: number,
): number {
  const pct = clamp(fraction, 0, 1)
  if (pct === 0) return 0
  const exact = position.curve.find((c) => Math.abs(c.pct - pct) < 1e-6)
  return exact ? exact.usd : (position.curve[position.curve.length - 1]?.usd ?? 0)
}
