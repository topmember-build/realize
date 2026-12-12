/**
 * Optional cross-check against a live venue quote.
 *
 * The model estimates slippage from CoinGecko pool reserves. Jupiter can give a
 * second opinion for the same sell, which is how we catch a stale pool or a
 * route our estimate missed. This is a check, not the source of truth: if
 * Jupiter is unreachable the app still works.
 */
const JUP_BASE = 'https://lite-api.jup.ag/swap/v1'
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

export interface VenueQuote {
  outAmountUsd: number
  priceImpactPct: number
  route: string[]
}

export async function fetchSellQuote(input: {
  mint: string
  amount: number
  decimals: number
  signal?: AbortSignal
}): Promise<VenueQuote | undefined> {
  const raw = Math.floor(input.amount * 10 ** input.decimals)
  if (!Number.isFinite(raw) || raw <= 0) return undefined

  const url = new URL(`${JUP_BASE}/quote`)
  url.searchParams.set('inputMint', input.mint)
  url.searchParams.set('outputMint', USDC_MINT)
  url.searchParams.set('amount', String(raw))
  url.searchParams.set('slippageBps', '100')

  const response = await fetch(url.toString(), { signal: input.signal })
  if (!response.ok) return undefined
  const quote = (await response.json()) as {
    outAmount?: string
    priceImpactPct?: string
    routePlan?: Array<{ swapInfo?: { label?: string } }>
  }
  if (!quote.outAmount) return undefined

  return {
    outAmountUsd: Number(quote.outAmount) / 1e6,
    priceImpactPct: Math.abs(Number(quote.priceImpactPct ?? 0)),
    route: (quote.routePlan ?? []).map((step) => step.swapInfo?.label ?? 'route').filter(Boolean),
  }
}
