/**
 * Exit targets are expressed as a share of paper value, not a multiple of the
 * current exit. "Tell me when selling gets back half of what the wallet says"
 * is a decision the reader can make; "2× today's estimate" is a moving number
 * that means nothing after the next price candle.
 */
export const EXIT_TARGETS = [0.25, 0.5, 0.75] as const

export type ExitTarget = (typeof EXIT_TARGETS)[number]

/**
 * The USD threshold for a given share of paper value.
 *
 * Whole dollars above $100, cents below, and never zero: a plan with a $0
 * target would fire on the next cron tick regardless of liquidity.
 */
export function targetFor(paperUsd: number, fraction: number): number {
  const paper = Number.isFinite(paperUsd) ? Math.max(0, paperUsd) : 0
  const share = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0
  const raw = paper * share
  if (raw >= 100) return Math.round(raw)
  return Math.max(0.01, Math.round(raw * 100) / 100)
}
