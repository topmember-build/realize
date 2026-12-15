import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AlertRule, TokenSnapshot } from '../../lib/realize/types'
import type { Env, KVStore } from './env'

const buildPortfolio = vi.hoisted(() => vi.fn())
const buildToken = vi.hoisted(() => vi.fn())
const sendPush = vi.hoisted(() => vi.fn())

vi.mock('./portfolio', () => ({ buildPortfolio, buildToken }))
vi.mock('./push', () => ({ sendPush }))

import { app, runWatcher } from './app'

const WALLET = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
const MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const CREATED = '2026-12-15T00:00:00.000Z'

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
    async delete(key: string): Promise<void> {
      map.delete(key)
    },
    async list(options?: { prefix?: string; limit?: number }) {
      const prefix = options?.prefix ?? ''
      const names = [...map.keys()].filter((key) => key.startsWith(prefix))
      const limit = options?.limit ?? 1000
      return { keys: names.slice(0, limit).map((name) => ({ name })), list_complete: names.length <= limit }
    },
  }
  return store
}

function envWith(kv = makeKv(), extra: Partial<Env> = {}): Env & { WATCH: KVStore } {
  return { CG_KEY: 'test', WATCH: kv, ...extra } as unknown as Env & { WATCH: KVStore }
}

function rule(overrides: Partial<AlertRule> = {}): AlertRule {
  return {
    id: 'rule-1',
    wallet: WALLET,
    mint: MINT,
    symbol: 'BONK',
    targetGapPct: -0.25,
    targetRealUsd: 100,
    amount: 1000,
    createdAt: CREATED,
    ...overrides,
  }
}

function token(overrides: Partial<TokenSnapshot> = {}): TokenSnapshot {
  return {
    mint: MINT,
    symbol: 'BONK',
    name: 'Bonk',
    decimals: 6,
    priceUsd: 1,
    pools: [{ address: 'pool-1', dex: 'raydium', baseReserve: 1_000_000, quoteReserveUsd: 1_000_000 }],
    volume24hUsd: 500_000,
    network: 'solana',
    ...overrides,
  }
}

beforeEach(() => {
  buildPortfolio.mockReset()
  buildToken.mockReset()
  sendPush.mockReset()
})

describe('watch API', () => {
  it('keeps amount server-side and never stores or returns armedSignature', async () => {
    const kv = makeKv()
    const env = envWith(kv)
    const res = await app.request(
      '/v1/watch',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          wallet: WALLET,
          mint: MINT,
          symbol: 'bonk',
          targetGapPct: -0.25,
          targetRealUsd: 1200,
          amount: 5000,
          armedSignature: 'sig-secret',
        }),
      },
      env,
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as Record<string, unknown>
    expect(body.symbol).toBe('BONK')
    expect(body.targetRealUsd).toBe(1200)
    expect(body).not.toHaveProperty('armedSignature')
    expect(body).not.toHaveProperty('amount')

    const keys = [...kv.map.keys()].filter((key) => key.startsWith('rule:'))
    expect(keys).toHaveLength(1)
    const stored = JSON.parse(kv.map.get(keys[0])!) as Record<string, unknown>
    expect(stored.amount).toBe(5000)
    expect(stored).not.toHaveProperty('armedSignature')

    const list = await app.request(`/v1/watches?wallet=${WALLET}`, {}, env)
    expect(list.status).toBe(200)
    const rules = (await list.json()) as Array<Record<string, unknown>>
    expect(rules).toHaveLength(1)
    expect(rules[0].id).toBe(body.id)
    expect(rules[0].targetRealUsd).toBe(1200)
    expect(rules[0]).not.toHaveProperty('armedSignature')
    expect(rules[0]).not.toHaveProperty('amount')
  })

  it('migrates legacy watches:v1 rules into per-rule keys without exposing secrets', async () => {
    const oldRule = { ...rule({ id: 'old-1', targetRealUsd: 50 }), armedSignature: 'sig-old' }
    const oldRule2 = rule({ id: 'old-2', targetRealUsd: 75 })
    const kv = makeKv({ 'watches:v1': [oldRule, oldRule2] })
    const env = envWith(kv)

    const res = await app.request(`/v1/watches?wallet=${WALLET}`, {}, env)
    expect(res.status).toBe(200)
    const rules = (await res.json()) as Array<Record<string, unknown>>
    expect(rules.map((item) => item.id).sort()).toEqual(['old-1', 'old-2'])
    expect(rules.every((item) => !('amount' in item) && !('armedSignature' in item))).toBe(true)

    expect(kv.map.has('watches:v1')).toBe(false)
    const migrated = JSON.parse(kv.map.get('rule:old-1')!) as Record<string, unknown>
    expect(migrated.amount).toBe(1000)
    expect(migrated).not.toHaveProperty('armedSignature')
  })

  it('rejects malformed bodies and invalid numeric fields', async () => {
    const env = envWith()
    const post = (body: string) =>
      app.request('/v1/watch', { method: 'POST', headers: { 'content-type': 'application/json' }, body }, env)

    expect((await post('{')).status).toBe(400)
    expect((await post(JSON.stringify({ wallet: WALLET, mint: MINT, amount: -1 }))).status).toBe(400)
    expect((await post(JSON.stringify({ wallet: WALLET, mint: MINT, targetRealUsd: -5 }))).status).toBe(400)
    expect((await post(JSON.stringify({ wallet: WALLET, mint: MINT, targetGapPct: 1 }))).status).toBe(400)
    const huge = JSON.stringify({ wallet: WALLET, mint: MINT, symbol: 'A'.repeat(9000) })
    expect((await post(huge)).status).toBe(413)
  })

  it('keeps push registration closed by default and requires both flag and secret when enabled', async () => {
    const body = JSON.stringify({ wallet: WALLET, token: 'ExponentPushToken[abcdefghijklmnopqrstuv]' })
    const init = { method: 'POST', headers: { 'content-type': 'application/json' }, body }

    const closed = await app.request('/v1/push/register', init, envWith())
    expect(closed.status).toBe(403)

    const kv = makeKv()
    const enabled = envWith(kv, { PUSH_ENABLED: 'true', PUSH_SECRET: 'open-sesame' })
    expect((await app.request('/v1/push/register', init, enabled)).status).toBe(403)
    const wrong = await app.request(
      '/v1/push/register',
      { ...init, headers: { ...init.headers, 'x-realize-secret': 'wrong' } },
      enabled,
    )
    expect(wrong.status).toBe(403)
    const ok = await app.request(
      '/v1/push/register',
      { ...init, headers: { ...init.headers, 'x-realize-secret': 'open-sesame' } },
      enabled,
    )
    expect(ok.status).toBe(200)
    expect(kv.map.has(`push:${WALLET}`)).toBe(true)
  })
})

describe('runWatcher', () => {
  it('does not fire for a honeypot even when its pools would absorb the sale', async () => {
    const stored = rule({ id: 'honeypot', targetRealUsd: 0.01 })
    const kv = makeKv({ 'rule:honeypot': stored })
    buildToken.mockResolvedValue(token({ isHoneypot: true }))

    await runWatcher(envWith(kv))

    const after = JSON.parse(kv.map.get('rule:honeypot')!) as AlertRule
    expect(after.lastFiredAt).toBeUndefined()
    expect(sendPush).not.toHaveBeenCalled()
  })

  it('does not fire a zero target on a honeypot, but does fire it when the exit has value', async () => {
    const kv = makeKv({ 'rule:zero': rule({ id: 'zero', targetRealUsd: 0 }) })
    buildToken.mockResolvedValueOnce(token({ isHoneypot: true }))
    await runWatcher(envWith(kv))
    expect((JSON.parse(kv.map.get('rule:zero')!) as AlertRule).lastFiredAt).toBeUndefined()

    buildToken.mockResolvedValueOnce(token({ isHoneypot: false }))
    await runWatcher(envWith(kv))
    const after = JSON.parse(kv.map.get('rule:zero')!) as AlertRule
    expect(after.lastFiredAt).toBeTruthy()
  })

  it('marks a healthy trigger fired per rule with push disabled, and pushes only when enabled', async () => {
    const kv = makeKv({ 'rule:healthy': rule({ id: 'healthy', targetRealUsd: 100 }) })
    buildToken.mockResolvedValue(token())
    const env = envWith(kv)
    await runWatcher(env)
    expect((JSON.parse(kv.map.get('rule:healthy')!) as AlertRule).lastFiredAt).toBeTruthy()
    expect(sendPush).not.toHaveBeenCalled()

    const pushKv = makeKv({
      'rule:healthy': rule({ id: 'healthy', targetRealUsd: 100 }),
      [`push:${WALLET}`]: ['ExponentPushToken[abcdefghijklmnopqrstuv]'],
    })
    buildToken.mockResolvedValue(token())
    await runWatcher(envWith(pushKv, { PUSH_ENABLED: 'true', PUSH_SECRET: 'open-sesame' }))
    expect(sendPush).toHaveBeenCalledTimes(1)
    expect(sendPush.mock.calls[0][1]).toEqual(['ExponentPushToken[abcdefghijklmnopqrstuv]'])
    expect((JSON.parse(pushKv.map.get('rule:healthy')!) as AlertRule).lastFiredAt).toBeTruthy()
  })
})
