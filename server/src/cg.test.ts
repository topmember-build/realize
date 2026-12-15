import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Env, KVStore } from './env'
import { fetchPools, getTokenRisk } from './cg'

const MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

function makeKv(seed: Record<string, unknown> = {}) {
  const map = new Map<string, string>()
  for (const [key, value] of Object.entries(seed)) map.set(key, JSON.stringify(value))
  const store: KVStore & { map: Map<string, string> } = {
    map,
    async get<T>(key: string): Promise<T | null> {
      const raw = map.get(key)
      return raw ? (JSON.parse(raw) as T) : null
    },
    async put(key: string, value: string): Promise<void> {
      map.set(key, value)
    },
  }
  return store
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function envWith(kv = makeKv()): Env & { WATCH: KVStore } {
  return { CG_KEY: 'test', CG_BASE: 'https://cg.test/api/v3', WATCH: kv } as unknown as Env & { WATCH: KVStore }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('fetchPools', () => {
  it('aggregates activity and age only from the six pools the model uses', async () => {
    const day = 86_400_000
    const now = Date.now()
    const data = Array.from({ length: 8 }, (_, index) => ({
      id: `solana_${index}`,
      attributes: {
        address: `pool-${index}`,
        dex_id: 'raydium',
        reserve_in_usd: (8 - index) * 1_000_000,
        base_token_price_usd: 2,
        volume_usd: { h24: (index + 1) * 1000 },
        transactions: { h24: { buys: index + 1, sells: 2 * (index + 1) } },
        // The deepest pool is 10 days old; later pools are much older.
        pool_created_at: new Date(now - (index === 0 ? 10 : 100 + index) * day).toISOString(),
      },
    }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ data })),
    )

    const { pools, meta } = await fetchPools(envWith(), MINT)
    expect(pools).toHaveLength(6)
    expect(pools.map((pool) => pool.address)).toEqual(['pool-0', 'pool-1', 'pool-2', 'pool-3', 'pool-4', 'pool-5'])
    expect(pools[0]).toMatchObject({ quoteReserveUsd: 4_000_000, baseReserve: 2_000_000 })
    // Pools 6 and 7 are outside the top six and must not inflate activity.
    expect(meta.volume24hUsd).toBe(21_000)
    expect(meta.buys24h).toBe(21)
    expect(meta.sells24h).toBe(42)
    // "Deepest pool" copy names the first pool, not the oldest pool on the page.
    expect(meta.poolAgeDays).toBeCloseTo(10, 1)
  })
})

describe('getTokenRisk', () => {
  it('caches a successful risk lookup and reports the honeypot flag', async () => {
    const kv = makeKv()
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        data: {
          attributes: {
            holders: { distribution_percentage: { top_10: '0.91' } },
            mint_authority: 'no',
            freeze_authority: 'yes',
            is_honeypot: 'yes',
            developer_holding_percentage: 12.5,
          },
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const env = envWith(kv)

    const first = await getTokenRisk(env, MINT)
    expect(first).toEqual({
      top10HolderPct: 91,
      mintAuthorityActive: false,
      freezeAuthorityActive: true,
      isHoneypot: true,
      devHoldingPct: 12.5,
    })
    const second = await getTokenRisk(env, MINT)
    expect(second).toEqual(first)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(kv.map.get(`risk:${MINT}`)).toBeTruthy()
  })

  it('returns the last known good risk on a transient failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const stale = {
      at: Date.now() - 11 * 60 * 1000,
      risk: { isHoneypot: true, top10HolderPct: 88, mintAuthorityActive: true, freezeAuthorityActive: false },
    }
    const kv = makeKv({ [`risk:${MINT}`]: stale })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('upstream down', { status: 500 })),
    )

    await expect(getTokenRisk(envWith(kv), MINT)).resolves.toEqual(stale.risk)
    expect(warn).toHaveBeenCalled()
  })

  it('throws and caches nothing when no previous risk exists', async () => {
    const kv = makeKv()
    const fetchMock = vi.fn(async () => new Response('upstream down', { status: 500 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(getTokenRisk(envWith(kv), MINT)).rejects.toThrow(/CoinGecko 500/)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(kv.map.has(`risk:${MINT}`)).toBe(false)
  })
})
