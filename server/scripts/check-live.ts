import { readFileSync } from 'node:fs'
import { buildToken } from '../src/portfolio'
import { realizePosition } from '../../lib/realize/model'
import type { Env } from '../src/env'

for (const line of readFileSync('.dev.vars', 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
  if (match && !process.env[match[1]]) process.env[match[1]] = match[2]
}

const env = {
  CG_KEY: process.env.CG_KEY,
  CG_BASE: process.env.CG_BASE,
  CG_KEY_HEADER: process.env.CG_KEY_HEADER,
  SOLANA_RPC_URL: process.env.SOLANA_RPC_URL,
} as Env

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const token = await buildToken(env, BONK)
console.log('token:', {
  symbol: token.symbol,
  decimals: token.decimals,
  priceUsd: token.priceUsd,
  pools: token.pools.length,
  deepestQuoteUsd: Math.round(Math.max(...token.pools.map((p) => p.quoteReserveUsd), 0)),
  volume24hUsd: Math.round(token.volume24hUsd),
  buys: token.buys24h,
  sells: token.sells24h,
  top10: token.top10HolderPct,
  mintAuthority: token.mintAuthorityActive,
  freezeAuthority: token.freezeAuthorityActive,
  honeypot: token.isHoneypot,
  devHolding: token.devHoldingPct,
  poolAgeDays: Math.round(token.poolAgeDays ?? 0),
})

const position = realizePosition({
  mint: token.mint,
  symbol: token.symbol,
  name: token.name,
  amount: 5_000_000_000,
  token,
})
console.log('position:', {
  paperUsd: Math.round(position.paperUsd),
  realUsd: Math.round(position.realUsd),
  gapPct: (position.gapPct * 100).toFixed(1) + '%',
  safeExitPct: (position.safeExitPct * 100).toFixed(1) + '%',
  exitScore: position.exitScore,
  signals: position.signals.map((s) => s.id),
})
