import { readFileSync } from 'node:fs'
import { buildPortfolio, buildToken } from '../src/portfolio'
import { realizePortfolio, realizePosition } from '../../lib/realize/model'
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

// `npm run check:live -- <wallet>`: the whole portfolio path on real data,
// through the same RPC the Worker uses.
const wallet = process.argv[2]
if (wallet) {
  const payload = await buildPortfolio(env, wallet)
  const portfolio = realizePortfolio(payload, 'live')
  console.log('portfolio:', {
    wallet,
    balances: payload.balances.length,
    priced: payload.tokens.length,
    withPools: payload.tokens.filter((t) => t.pools.length).length,
    paperUsd: Math.round(portfolio.summary.paperUsd),
    realUsd: Math.round(portfolio.summary.realUsd),
    gapPct: (portfolio.summary.gapPct * 100).toFixed(1) + '%',
    stuckUsd: Math.round(portfolio.summary.stuckUsd),
  })
  for (const p of portfolio.positions.slice(0, 6)) {
    console.log(
      `  ${p.symbol.padEnd(10)} paper ${Math.round(p.paperUsd).toString().padStart(9)}  real ${Math.round(p.realUsd)
        .toString()
        .padStart(9)}  ${(p.gapPct * 100).toFixed(0)}%`,
    )
  }
}
