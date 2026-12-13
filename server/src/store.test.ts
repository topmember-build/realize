import { describe, expect, it, vi } from 'vitest'
import type { Env } from './env'
import { getCached, putCached } from './store'

function envWith(put: (key: string, value: string, options?: { expirationTtl?: number }) => Promise<void>) {
  return { CG_KEY: 'test', WATCH: { get: async () => null, put } } as unknown as Env
}

describe('putCached', () => {
  // Cloudflare KV rejects expirationTtl < 60, and the first deployed proxy
  // answered every /v1/portfolio with a 502 for exactly that reason.
  it('raises a TTL below Cloudflare KV’s 60 second floor', async () => {
    const put = vi.fn(async () => {})
    await putCached(envWith(put), 'pf:abc', { ok: true }, 45)
    expect(put).toHaveBeenCalledWith('pf:abc', JSON.stringify({ ok: true }), { expirationTtl: 60 })
  })

  it('leaves a valid TTL alone', async () => {
    const put = vi.fn(async () => {})
    await putCached(envWith(put), 'pf:abc', { ok: true }, 90)
    expect(put.mock.calls[0][2]).toEqual({ expirationTtl: 90 })
  })

  it('never fails the response when the cache write fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const put = vi.fn(async () => {
      throw new Error('KV unavailable')
    })
    await expect(putCached(envWith(put), 'pf:abc', { ok: true }, 90)).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('is a no-op without a KV binding', async () => {
    await expect(putCached({ CG_KEY: 'test' } as Env, 'k', {}, 90)).resolves.toBeUndefined()
    await expect(getCached({ CG_KEY: 'test' } as Env, 'k')).resolves.toBeUndefined()
  })
})
