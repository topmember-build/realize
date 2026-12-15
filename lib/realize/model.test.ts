import { describe, expect, it } from 'vitest'
import { DEMO_PAYLOAD } from './demo'
import { exitCurve, maxExitUnderImpact, realizePortfolio, realizePosition, sellProceeds } from './model'
import type { Pool, TokenSnapshot } from './types'

const pool = (over: Partial<Pool> = {}): Pool => ({
  address: 'pool',
  dex: 'test',
  baseReserve: 1_000_000,
  quoteReserveUsd: 100_000,
  feeBps: 0,
  ...over,
})

const token = (over: Partial<TokenSnapshot> = {}): TokenSnapshot => ({
  mint: 'mint',
  symbol: 'TKN',
  name: 'Token',
  decimals: 6,
  priceUsd: 0.1,
  pools: [pool()],
  volume24hUsd: 1_000_000,
  ...over,
})

describe('sellProceeds', () => {
  it('matches the constant product formula', () => {
    // x * y = k, sell 100k into a 1M / $100k pool => 100k * 100k / 1.1M
    expect(sellProceeds(100_000, [pool()])).toBeCloseTo(9_090.909, 3)
  })

  it('returns about half the quote reserve when emptying a pool', () => {
    // MAX_POOL_DRAIN leaves 0.1% behind: 999k of 1M sells for ~49,975 of 100k.
    const proceeds = sellProceeds(1_000_000, [pool()])
    expect(proceeds).toBeGreaterThan(49_900)
    expect(proceeds).toBeLessThan(50_000)
  })

  it('returns zero with no pools', () => {
    expect(sellProceeds(1_000, [])).toBe(0)
  })

  it('routes the remainder into the next pool', () => {
    const pools = [pool({ address: 'a', baseReserve: 100, quoteReserveUsd: 100 }), pool({ address: 'b' })]
    const out = sellProceeds(100_050, pools)
    // 100 tokens absorbed by the small pool for ~$50, then the rest into the big one
    expect(out).toBeGreaterThan(50)
    expect(out).toBeLessThan(sellProceeds(100_100, [pools[1]]))
  })

  it('applies fees', () => {
    const withFee = sellProceeds(100_000, [pool({ feeBps: 100 })])
    expect(withFee).toBeLessThan(sellProceeds(100_000, [pool()]))
  })
})

describe('maxExitUnderImpact', () => {
  it('never exceeds the position', () => {
    expect(maxExitUnderImpact(1_000, [pool()], 0.1)).toBeLessThanOrEqual(1)
  })

  it('allows a deeper exit than a shallow pool', () => {
    const shallow = maxExitUnderImpact(100_000, [pool()], 0.1)
    const deep = maxExitUnderImpact(100_000, [pool({ baseReserve: 50_000_000, quoteReserveUsd: 5_000_000 })], 0.1)
    expect(deep).toBeGreaterThan(shallow)
  })

  it('is zero without pools', () => {
    expect(maxExitUnderImpact(1_000, [], 0.1)).toBe(0)
  })
})

describe('realizePosition', () => {
  it('shows a negative gap for a thin long-tail token', () => {
    const position = realizePosition({ mint: 'mint', symbol: 'TKN', name: 'Token', amount: 800_000, token: token() })
    expect(position.paperUsd).toBeCloseTo(80_000, 0)
    expect(position.realUsd).toBeLessThan(position.paperUsd)
    expect(position.gapPct).toBeLessThan(0)
    expect(position.impactPct).toBeGreaterThan(0.4)
  })

  it('is almost flat for deep liquidity', () => {
    const deep = token({
      pools: [pool({ baseReserve: 500_000_000, quoteReserveUsd: 50_000_000 })],
    })
    const position = realizePosition({ mint: 'mint', symbol: 'TKN', name: 'Token', amount: 1_000, token: deep })
    expect(position.gapPct).toBeGreaterThan(-0.01)
  })

  it('treats tokens with no pool as unsellable', () => {
    const position = realizePosition({
      mint: 'mint',
      symbol: 'TKN',
      name: 'Token',
      amount: 1_000,
      token: token({ pools: [] }),
    })
    expect(position.realUsd).toBe(0)
    expect(position.hasPools).toBe(false)
    expect(position.signals.some((s) => s.id === 'no-pools')).toBe(true)
    expect(position.exitScore).toBeLessThan(50)
  })

  it('flags live mint and freeze authorities', () => {
    const position = realizePosition({
      mint: 'mint',
      symbol: 'TKN',
      name: 'Token',
      amount: 1_000,
      token: token({ mintAuthorityActive: true, freezeAuthorityActive: true, top10HolderPct: 91 }),
    })
    expect(position.signals.map((s) => s.id)).toEqual(
      expect.arrayContaining(['mint-authority', 'freeze-authority', 'holders']),
    )
  })

  it('produces a monotonic exit curve capped above paper value', () => {
    const position = realizePosition({ mint: 'mint', symbol: 'TKN', name: 'Token', amount: 500_000, token: token() })
    expect(position.curve).toHaveLength(10)
    for (let i = 1; i < position.curve.length; i++) {
      expect(position.curve[i].usd).toBeGreaterThanOrEqual(position.curve[i - 1].usd)
    }
    expect(position.curve[9].usd).toBeLessThanOrEqual(position.paperUsd + 0.001)
  })

  it('keeps exit score in range', () => {
    const position = realizePosition({ mint: 'mint', symbol: 'TKN', name: 'Token', amount: 10, token: token() })
    expect(position.exitScore).toBeGreaterThanOrEqual(0)
    expect(position.exitScore).toBeLessThanOrEqual(100)
  })
})

describe('exitCurve', () => {
  it('starts at 10% and ends at 100%', () => {
    const curve = exitCurve(10_000, [pool()], 0.1)
    expect(curve[0].pct).toBeCloseTo(0.1)
    expect(curve[curve.length - 1].pct).toBe(1)
  })
})

describe('realizePortfolio', () => {
  it('computes the demo wallet as dramatically overstated', () => {
    const portfolio = realizePortfolio(DEMO_PAYLOAD, 'demo')
    expect(portfolio.positions.length).toBeGreaterThan(5)
    expect(portfolio.summary.paperUsd).toBeGreaterThan(18_000)
    expect(portfolio.summary.realUsd).toBeLessThan(portfolio.summary.paperUsd * 0.5)
    expect(portfolio.summary.gapPct).toBeLessThan(-0.5)
    expect(portfolio.summary.stuckUsd).toBeGreaterThan(10_000)
  })

  it('sorts the worst offender first', () => {
    const portfolio = realizePortfolio(DEMO_PAYLOAD, 'demo')
    expect(portfolio.positions[0].gapPct).toBeLessThanOrEqual(portfolio.positions[1].gapPct)
    expect(['TRLLN', 'AIRX']).toContain(portfolio.positions[0].symbol)
  })

  it('drops dust and unknown mints', () => {
    const portfolio = realizePortfolio(
      {
        wallet: 'w',
        asOf: new Date().toISOString(),
        balances: [
          { mint: 'mint', amount: 10 },
          { mint: 'unknown', amount: 1_000_000 },
          { mint: 'mint', amount: 0.0000001 },
        ],
        tokens: [token()],
      },
      'demo',
    )
    expect(portfolio.positions).toHaveLength(1)
  })
})
