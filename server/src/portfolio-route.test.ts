import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Env, KVStore } from './env'
import type { PortfolioPayload } from '../../lib/realize/types'

const buildPortfolio = vi.hoisted(() => vi.fn())

vi.mock('./portfolio', () => ({
  buildPortfolio,
  buildToken: vi.fn(),
}))

import { app } from './app'

const WALLET = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'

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

function payload(asOf: string): PortfolioPayload {
  return { wallet: WALLET, asOf, balances: [], tokens: [] }
}

describe('GET /v1/portfolio caching', () => {
  beforeEach(() => {
    buildPortfolio.mockReset()
  })

  it('answers from the fresh cache without pricing again', async () => {
    const fresh = payload('2026-12-14T06:00:00.000Z')
    const env = { CG_KEY: 'test', WATCH: makeKv({ [`pf:${WALLET}`]: fresh }) } as unknown as Env

    const res = await app.request(`/v1/portfolio?wallet=${WALLET}`, {}, env)
    expect(res.status).toBe(200)
    expect(((await res.json()) as PortfolioPayload).asOf).toBe(fresh.asOf)
    expect(buildPortfolio).not.toHaveBeenCalled()
  })

  it('serves a stale copy immediately and refreshes behind the response', async () => {
    const stale = payload('2026-12-14T05:00:00.000Z')
    const next = payload('2026-12-14T07:00:00.000Z')
    buildPortfolio.mockResolvedValue(next)
    const kv = makeKv({ [`pf:stale:${WALLET}`]: stale })
    const env = { CG_KEY: 'test', WATCH: kv } as unknown as Env

    const res = await app.request(`/v1/portfolio?wallet=${WALLET}`, {}, env)
    expect(res.status).toBe(200)
    expect(res.headers.get('x-realize-cache')).toBe('stale')
    // The reader gets the old numbers, not a 27-second wait.
    expect(((await res.json()) as PortfolioPayload).asOf).toBe(stale.asOf)

    await vi.waitFor(() => {
      expect(kv.map.get(`pf:${WALLET}`)).toBeTruthy()
      expect(kv.map.get(`pf:stale:${WALLET}`)).toBeTruthy()
    })
    expect(JSON.parse(kv.map.get(`pf:${WALLET}`)!).asOf).toBe(next.asOf)
    expect(buildPortfolio).toHaveBeenCalledTimes(1)
  })

  it('prices once on a miss and writes both caches', async () => {
    const fresh = payload('2026-12-14T07:00:00.000Z')
    buildPortfolio.mockResolvedValue(fresh)
    const kv = makeKv()
    const env = { CG_KEY: 'test', WATCH: kv } as unknown as Env

    const res = await app.request(`/v1/portfolio?wallet=${WALLET}`, {}, env)
    expect(res.status).toBe(200)
    expect(((await res.json()) as PortfolioPayload).asOf).toBe(fresh.asOf)
    expect(kv.map.get(`pf:${WALLET}`)).toBeTruthy()
    expect(kv.map.get(`pf:stale:${WALLET}`)).toBeTruthy()
  })

  it('rejects a wallet that is not a base58 address', async () => {
    const env = { CG_KEY: 'test', WATCH: makeKv() } as unknown as Env
    const res = await app.request('/v1/portfolio?wallet=not-a-wallet', {}, env)
    expect(res.status).toBe(400)
    expect(buildPortfolio).not.toHaveBeenCalled()
  })
})
