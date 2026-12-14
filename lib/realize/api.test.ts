import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEMO_PAYLOAD } from './demo'
import { fetchPortfolio } from './api'

describe('fetchPortfolio', () => {
  afterEach(() => vi.unstubAllGlobals())

  // A request that was canceled while the phone was behind the wallet usually
  // finished on the proxy. One short retry should turn that into live data.
  it('retries a canceled first read and returns live data', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Fetch request has been canceled.'))
      .mockResolvedValueOnce({ ok: true, json: async () => DEMO_PAYLOAD })
    vi.stubGlobal('fetch', fetchMock)

    const result = await fetchPortfolio('wallet')

    expect(result.source).toBe('live')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  // The Nokia failed to resolve the Worker's hostname twice in two recordings.
  // DNS on a phone comes back within a second, so one retry is cheap; when the
  // phone is genuinely offline both attempts fail fast and the labelled card
  // still appears.
  it('retries once when the phone cannot resolve the host', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(
        new Error(
          'Unable to resolve host "realize-proxy.topmemberdidit.workers.dev": No address associated with hostname',
        ),
      )
      .mockResolvedValueOnce({ ok: true, json: async () => DEMO_PAYLOAD })
    vi.stubGlobal('fetch', fetchMock)

    const result = await fetchPortfolio('wallet')

    expect(result.source).toBe('live')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('keeps a labelled demo fallback when both reads fail', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('Fetch request has been canceled.'))
    vi.stubGlobal('fetch', fetchMock)

    const result = await fetchPortfolio('wallet')

    expect(result.source).toBe('demo-fallback')
    expect(result.error).toMatch(/canceled/)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
