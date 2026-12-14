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

describe('/health', () => {
  // A public status route is the easiest place to leak a paid endpoint by
  // accident: the URL's query string holds the key and its host names the
  // provider. Report a state, never either of those.
  it('reports that the RPC is configured without naming it', async () => {
    const res = await app.request('/health', {}, env)
    expect(await res.json()).toMatchObject({ ok: true, coinGeckoKey: true, rpc: 'configured' })
    const text = await (await app.request('/health', {}, env)).text()
    expect(text).not.toContain('secret')
    expect(text).not.toContain('helius')
  })

  it('distinguishes the public default from a configured endpoint', async () => {
    const bare = { CG_KEY: 'test' } as unknown as Env
    const body = (await (await app.request('/health', {}, bare)).json()) as { rpc: string }
    expect(body.rpc).toBe('public-default')
  })
})

describe('Digital Asset Links', () => {
  // Wallet apps check this file against the APK's package and signing
  // certificate before they trust the dApp identity.
  it('publishes the release certificate for the app package', async () => {
    const res = await app.request('/.well-known/assetlinks.json', {}, env)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('application/json')
    const body = (await res.json()) as Array<{
      relation: string[]
      target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] }
    }>
    expect(body[0].relation).toContain('delegate_permission/common.handle_all_urls')
    expect(body[0].target.namespace).toBe('android_app')
    expect(body[0].target.package_name).toBe('com.realize.mobile')
    expect(body[0].target.sha256_cert_fingerprints).toEqual([
      '3E:D4:BF:29:96:90:09:0E:1B:D3:55:A3:86:AA:39:AE:6C:73:5B:FB:3D:B1:69:97:E3:D0:F6:DA:98:92:29:FE',
    ])
  })
})
