import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Env } from './env'
import { getTokenBalances } from './solana'

const env = { CG_KEY: 'test', SOLANA_RPC_URL: 'https://rpc.invalid/?api-key=x' } as Env

function respond(body: unknown, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })),
  )
}

function account(mint: string, amount: string, decimals: number) {
  return {
    account: {
      data: {
        parsed: {
          info: { mint, tokenAmount: { amount, decimals, uiAmount: Number(amount) / 10 ** decimals } },
        },
      },
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('getTokenBalances', () => {
  it('sums token accounts across both token programs', async () => {
    let call = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        call += 1
        const value = call === 1 ? [account('MintA', '1500000', 6)] : [account('MintA', '500000', 6)]
        return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { value } }), { status: 200 })
      }),
    )
    const balances = await getTokenBalances(env, 'Wallet')
    expect(balances).toEqual([{ mint: 'MintA', amount: 2, decimals: 6 }])
  })

  it('returns an empty list for a wallet with no token accounts', async () => {
    respond({ jsonrpc: '2.0', id: 1, result: { value: [] } })
    await expect(getTokenBalances(env, 'Wallet')).resolves.toEqual([])
  })

  // The public RPC rejects data-centre IPs. Swallowing that reported every
  // wallet as empty, which is a lie the UI then printed.
  it('throws when every RPC call fails instead of reporting an empty wallet', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    respond({}, 403)
    await expect(getTokenBalances(env, 'Wallet')).rejects.toThrow(/RPC unavailable/)
  })

  it('still answers when only one of the two programs fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let call = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        call += 1
        if (call === 1) return new Response('{}', { status: 403 })
        return new Response(
          JSON.stringify({ jsonrpc: '2.0', id: 1, result: { value: [account('MintB', '2000000', 6)] } }),
          { status: 200 },
        )
      }),
    )
    await expect(getTokenBalances(env, 'Wallet')).resolves.toEqual([{ mint: 'MintB', amount: 2, decimals: 6 }])
  })
})
