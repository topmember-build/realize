/**
 * Shared types for Realize.
 *
 * These types are used by both the mobile app and the Cloudflare Worker proxy
 * (see `server/`). Keep this folder free of React Native and Node imports so the
 * worker can bundle it.
 */

export type Severity = 'low' | 'medium' | 'high'

/** A liquidity pool that can absorb a sell. Reserves are in UI units / USD. */
export interface Pool {
  address: string
  dex: string
  /** Base-token reserve in whole tokens. */
  baseReserve: number
  /** Quote-token reserve expressed in USD. */
  quoteReserveUsd: number
  /** Pool fee in basis points. Defaults to DEFAULT_FEE_BPS when unknown. */
  feeBps?: number
}

/** Everything the model needs to know about one token, fetched from CoinGecko. */
export interface TokenSnapshot {
  mint: string
  symbol: string
  name: string
  decimals: number
  /** Mid / last price in USD from CoinGecko onchain data. */
  priceUsd: number
  imageUrl?: string
  pools: Pool[]
  volume24hUsd: number
  buys24h?: number
  sells24h?: number
  /** Share of supply held by the top 10 non-pool wallets, 0-100. */
  top10HolderPct?: number
  mintAuthorityActive?: boolean
  freezeAuthorityActive?: boolean
  /** CoinGecko/GeckoTerminal flag: sells are blocked on this token. */
  isHoneypot?: boolean
  /** Share of supply still held by the deployer, 0-100. */
  devHoldingPct?: number
  /** Age of the deepest pool in days, when known. */
  poolAgeDays?: number
  /** Network id used by CoinGecko, e.g. "solana". */
  network?: string
}

/** A token balance in the connected wallet, in whole tokens. */
export interface RawBalance {
  mint: string
  amount: number
}

export interface RiskSignal {
  id: string
  severity: Severity
  label: string
  detail: string
}

export interface CurvePoint {
  /** Fraction of the position sold, 0-1. */
  pct: number
  /** USD received after slippage and fees. */
  usd: number
  /** Price impact for this sell size, 0-1. */
  impactPct: number
}

export interface PositionRealization {
  mint: string
  symbol: string
  name: string
  imageUrl?: string
  amount: number
  decimals: number
  priceUsd: number
  /** Pools used for the estimate, deepest first. */
  pools: Pool[]
  /** What the wallet displays. */
  paperUsd: number
  /** What a full exit would actually return, after slippage and fees. */
  realUsd: number
  /** (real - paper) / paper. Negative means the wallet is overstating. */
  gapPct: number
  /** Price impact of selling the whole position into indexed pools. */
  impactPct: number
  /** Position size as a fraction of the deepest pool's base reserve. */
  poolSharePct: number
  /** Position notional as a multiple of 24h volume, in percent. */
  volumeSharePct?: number
  /** Largest sell size (fraction) that keeps impact under 2%. */
  safeExitPct: number
  curve: CurvePoint[]
  signals: RiskSignal[]
  /** 0-100. Higher means an exit is more likely to behave like the quoted price. */
  exitScore: number
  hasPools: boolean
}

export interface PortfolioSummary {
  paperUsd: number
  realUsd: number
  gapPct: number
  positionCount: number
  /** Positions where paper value exceeds realizable value by more than 50%. */
  overstatedCount: number
  /** Total paper value sitting in positions with no indexed exit at all. */
  stuckUsd: number
}

export interface Portfolio {
  wallet: string
  label?: string
  asOf: string
  source: 'live' | 'demo' | 'demo-fallback'
  positions: PositionRealization[]
  summary: PortfolioSummary
}

/** Shape returned by the proxy. The app runs the model over this. */
export interface PortfolioPayload {
  wallet: string
  label?: string
  asOf: string
  balances: RawBalance[]
  tokens: TokenSnapshot[]
}

export interface AlertRule {
  id: string
  wallet: string
  mint: string
  symbol: string
  /** Fire when the gap narrows to this fraction, e.g. 0.25. */
  targetGapPct: number
  /** Fire when realizable value rises to at least this many USD. */
  targetRealUsd?: number
  /** Position size at arm time, in whole tokens, so the watcher can re-price it. */
  amount?: number
  createdAt: string
  lastFiredAt?: string
  armedSignature?: string
}
