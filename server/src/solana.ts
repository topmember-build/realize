/**
 * Solana RPC helpers. Used for balances and for the two facts CoinGecko does
 * not report: whether the mint and freeze authorities are still live, and the
 * true decimals/supply of a token.
 */
import type { Env } from './env'

const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const RPC_FALLBACK = 'https://api.mainnet-beta.solana.com'

export interface Balance {
  mint: string
  amount: number
  decimals: number
}

export interface MintFacts {
  decimals: number
  supply: number
  mintAuthorityActive: boolean
  freezeAuthorityActive: boolean
}

export async function rpc<T>(env: Env, method: string, params: unknown[]): Promise<T> {
  const response = await fetch(env.SOLANA_RPC_URL || RPC_FALLBACK, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  if (!response.ok) throw new Error(`RPC ${response.status} on ${method}`)
  const json = (await response.json()) as { result?: T; error?: { message?: string } }
  if (json.error) throw new Error(`RPC ${method}: ${json.error.message ?? 'unknown error'}`)
  if (!json.result) throw new Error(`RPC ${method}: empty result`)
  return json.result
}

interface ParsedTokenAccount {
  account: {
    data: {
      parsed?: {
        info?: {
          mint?: string
          tokenAmount?: { amount?: string; decimals?: number; uiAmount?: number | null }
        }
      }
    }
  }
}

/** All SPL balances for an owner, including Token-2022. */
export async function getTokenBalances(env: Env, owner: string): Promise<Balance[]> {
  const balances = new Map<string, Balance>()
  const programs = [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]

  // Both programs are read at once. They used to run one after the other, which
  // put two RPC round trips in front of the very first screen after a connect;
  // on a phone that read aborted at the old 30 s timeout and the app fell back
  // to demo numbers. Nothing here depends on the order of the two responses.
  const reads = await Promise.all(
    programs.map(async (programId) => {
      try {
        const result = await rpc<{ value: ParsedTokenAccount[] }>(env, 'getTokenAccountsByOwner', [
          owner,
          { programId },
          { encoding: 'jsonParsed' },
        ])
        return { items: result.value ?? [] }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        console.warn(`balance read failed for ${programId}: ${message}`)
        return { error: message }
      }
    }),
  )

  const failures: string[] = []
  for (const read of reads) {
    if (read.error) {
      failures.push(read.error)
      continue
    }
    for (const item of read.items ?? []) {
      const info = item.account?.data?.parsed?.info
      const mint = info?.mint
      const tokenAmount = info?.tokenAmount
      if (!mint || !tokenAmount) continue
      const decimals = tokenAmount.decimals ?? 0
      const amount =
        typeof tokenAmount.uiAmount === 'number' && Number.isFinite(tokenAmount.uiAmount)
          ? tokenAmount.uiAmount
          : Number(tokenAmount.amount ?? 0) / 10 ** decimals
      if (!Number.isFinite(amount) || amount <= 0) continue
      const existing = balances.get(mint)
      balances.set(mint, {
        mint,
        amount: (existing?.amount ?? 0) + amount,
        decimals: existing?.decimals ?? decimals,
      })
    }
  }

  // An empty wallet answers with zero accounts and no error. If every call
  // failed instead, reporting "nothing in this wallet" would be a lie: the
  // public RPC rejects data-centre IPs, which is how this failed in production.
  if (!balances.size && failures.length === programs.length) {
    throw new Error(`Solana RPC unavailable (${failures[0]})`)
  }

  return [...balances.values()]
}

/** Mint authorities and supply for a batch of mints, in one RPC call. */
export async function getMintFacts(env: Env, mints: string[]): Promise<Map<string, MintFacts>> {
  const out = new Map<string, MintFacts>()
  const unique = [...new Set(mints)].filter(Boolean).slice(0, 100)
  if (!unique.length) return out

  try {
    const result = await rpc<{
      value: Array<{ data?: { parsed?: { info?: Record<string, unknown> } } } | null>
    }>(env, 'getMultipleAccounts', [unique, { encoding: 'jsonParsed' }])

    unique.forEach((mint, index) => {
      const info = result.value?.[index]?.data?.parsed?.info as Record<string, unknown> | undefined
      if (!info) return
      out.set(mint, {
        decimals: Number(info.decimals ?? 6),
        supply: Number(info.supply ?? 0) / 10 ** Number(info.decimals ?? 0),
        mintAuthorityActive: Boolean(info.mintAuthority),
        freezeAuthorityActive: Boolean(info.freezeAuthority),
      })
    })
  } catch (error) {
    console.warn('mint facts failed', error)
  }

  return out
}
