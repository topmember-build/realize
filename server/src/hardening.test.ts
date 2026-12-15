import { describe, expect, it, vi } from 'vitest'
import type { Env, KVStore } from './env'

vi.mock('./portfolio', () => ({
  buildPortfolio: vi.fn(async () => {
    throw new Error('upstream rpc said https://rpc.secret/?api-key=leak')
  }),
  buildToken: vi.fn(async () => {
    throw new Error('CoinGecko 401 key=leak')
  }),
}))

import { app } from './app'

const WALLET = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
const MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

function memoryKv(): KVStore {
  const map = new Map<string, string>()
  return {
    async get<T>(key: string): Promise<T | null> {
      const raw = map.get(key)
      return raw ? (JSON.parse(raw) as T) : null
    },
    async put(key: string, value: string): Promise<void> {
      map.set(key, value)
    },
  }
}

function envWith(extra: Partial<Env> = {}): Env {
  return { CG_KEY: 'test', WATCH: memoryKv(), ...extra }
}

describe('request hardening', () => {
  it('rate limits repeated watch creation from one address', async () => {
    const env = envWith()
    const post = () =>
      app.request('/v1/watch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }, env)

    for (let attempt = 1; attempt <= 30; attempt += 1) {
      expect((await post()).status).toBe(400)
    }
    const limited = await post()
    expect(limited.status).toBe(429)
    expect(limited.headers.get('retry-after')).toBeTruthy()
  })

  it('does not echo upstream error text to clients', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const env = envWith()

    const portfolio = await app.request(`/v1/portfolio?wallet=${WALLET}`, {}, env)
    expect(portfolio.status).toBe(502)
    expect(await portfolio.text()).not.toContain('secret')

    const token = await app.request(`/v1/token/${MINT}`, {}, env)
    expect(token.status).toBe(502)
    expect(await token.text()).not.toContain('leak')

    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('adds no wildcard CORS header and only echoes configured origins', async () => {
    const env = envWith({ ALLOWED_ORIGINS: 'https://ok.example' })
    const evil = await app.request('/v1/nope', { headers: { origin: 'https://evil.example' } }, env)
    expect(evil.headers.get('access-control-allow-origin')).toBeNull()

    const preflight = await app.request(
      '/v1/watch',
      {
        method: 'OPTIONS',
        headers: { origin: 'https://ok.example', 'access-control-request-method': 'POST' },
      },
      env,
    )
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-allow-origin')).toBe('https://ok.example')

    const rejectedPreflight = await app.request(
      '/v1/watch',
      {
        method: 'OPTIONS',
        headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' },
      },
      env,
    )
    expect(rejectedPreflight.headers.get('access-control-allow-origin')).toBeNull()
  })
})
