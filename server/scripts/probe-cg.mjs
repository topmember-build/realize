/**
 * Endpoint probe. Run this first, before building anything:
 *
 *   cd server
 *   npm run probe
 *
 * Reads `server/.dev.vars` automatically (the same file `wrangler dev` uses), so
 * the key never has to be exported into your shell or written into the repo.
 *
 * It prints status + a shape sample for every CoinGecko endpoint Realize uses,
 * so you can see exactly which ones your plan can reach.
 */
import { existsSync, readFileSync } from 'node:fs'

const envFile = new URL('../.dev.vars', import.meta.url)
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, '')
    }
  }
}

const BASE = process.env.CG_BASE || 'https://pro-api.coingecko.com/api/v3'
const HEADER = process.env.CG_KEY_HEADER || (BASE.includes('pro-api') ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key')
const KEY = process.env.CG_KEY
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

if (!KEY) {
  console.error('Set CG_KEY first. Example: $env:CG_KEY="CG-..."')
  process.exit(1)
}

async function probe(name, path) {
  const url = `${BASE.replace(/\/$/, '')}${path}`
  try {
    const response = await fetch(url, { headers: { accept: 'application/json', [HEADER]: KEY } })
    const text = await response.text()
    let shape = text.slice(0, 240)
    try {
      const json = JSON.parse(text)
      shape = JSON.stringify(json, null, 0).slice(0, 320)
    } catch {}
    console.log(`\n${response.ok ? 'OK ' : 'ERR'} ${response.status}  ${name}`)
    console.log(`    ${path}`)
    console.log(`    ${shape}`)
  } catch (error) {
    console.log(`\nERR      ${name}\n    ${path}\n    ${error}`)
  }
}

await probe('token price + metadata (multi)', `/onchain/networks/solana/tokens/multi/${BONK}`)
await probe('simple token price', `/simple/networks/solana/token_price/${BONK}`)
await probe('pools for token', `/onchain/networks/solana/tokens/${BONK}/pools?page=1`)
await probe('token info (holders)', `/onchain/networks/solana/tokens/${BONK}/info`)
await probe('recent trades', `/onchain/networks/solana/tokens/${BONK}/trades?trade_volume_in_usd_greater_than=100`)
console.log('\nDone. Adjust parsers in src/cg.ts if a shape differs.')
