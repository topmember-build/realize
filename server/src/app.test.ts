import { describe, expect, it } from 'vitest'
import type { Env } from './env'
import { app } from './app'

const env = { CG_KEY: 'test', SOLANA_RPC_URL: 'https://mainnet.helius-rpc.com/?api-key=secret' } as unknown as Env

describe('the bare URL', () => {
  // Hono's default is a bare "404 Not Found", and the root URL is the first
  // thing anyone pastes into a browser. It made a healthy deployment look dead.
  it('answers with an index instead of a 404', async () => {
    const res = await app.request('/', {}, env)
    expect(res.status).toBe(200)
    const body = (await res.json()) as Record<string, unknown>
    expect(body.service).toContain('Realize')
    expect(JSON.stringify(body)).toContain('/v1/portfolio')
  })

  it('never leaks the RPC key from the index', async () => {
    const res = await app.request('/', {}, env)
    expect(await res.text()).not.toContain('secret')
  })

  it('answers an unknown path with JSON, not a plain-text page', async () => {
    const res = await app.request('/v1/nope', {}, env)
    expect(res.status).toBe(404)
    expect(res.headers.get('content-type')).toContain('application/json')
    expect(((await res.json()) as { path: string }).path).toBe('/v1/nope')
  })
})
