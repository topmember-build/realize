/**
 * Bundled demo wallet.
 *
 * This exists for one reason: a judge installing the APK usually connects an
 * empty wallet. Without a demo they would see nothing, which is the fastest way
 * to lose a hackathon. The demo is explicitly labelled and the numbers are
 * illustrative. Every market here is fictional; nothing claims to be live data.
 */
import type { PortfolioPayload } from './types'

const DAYS = 24 * 60 * 60 * 1000

export const DEMO_PAYLOAD: PortfolioPayload = {
  wallet: 'DemoWallet1111111111111111111111111111111111',
  label: 'Demo wallet',
  asOf: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
  balances: [
    { mint: 'So11111111111111111111111111111111111111112', amount: 12.4 },
    { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', amount: 1_850 },
    { mint: 'DEMOmoonpup111111111111111111111111111111111', amount: 8_400_000 },
    { mint: 'DEMOtrlln1111111111111111111111111111111111', amount: 100_000_000 },
    { mint: 'DEMOairdropx11111111111111111111111111111111', amount: 1_000_000 },
    { mint: 'DEMOpts11111111111111111111111111111111111', amount: 1_000_000 },
    { mint: 'SKRb1n1111111111111111111111111111111111111', amount: 900 },
  ],
  tokens: [
    {
      mint: 'So11111111111111111111111111111111111111112',
      symbol: 'SOL',
      name: 'Solana',
      decimals: 9,
      priceUsd: 189.2,
      pools: [{ address: 'demo-sol-usdc', dex: 'Demo DEX', baseReserve: 253_700, quoteReserveUsd: 48_000_000 }],
      volume24hUsd: 612_000_000,
      top10HolderPct: 18,
      network: 'solana',
    },
    {
      mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      symbol: 'USDC',
      name: 'USD Coin',
      decimals: 6,
      priceUsd: 1,
      pools: [{ address: 'demo-usdc-usdt', dex: 'Demo DEX', baseReserve: 96_000_000, quoteReserveUsd: 96_000_000 }],
      volume24hUsd: 1_400_000_000,
      top10HolderPct: 42,
      network: 'solana',
    },
    {
      mint: 'DEMOmoonpup111111111111111111111111111111111',
      symbol: 'MOONPUP',
      name: 'MoonPup',
      decimals: 6,
      priceUsd: 0.000412,
      pools: [{ address: 'demo-moonpup-sol', dex: 'Demo DEX', baseReserve: 6_000_000, quoteReserveUsd: 2_472 }],
      volume24hUsd: 18_400,
      buys24h: 41,
      sells24h: 63,
      top10HolderPct: 58,
      mintAuthorityActive: true,
      poolAgeDays: 26,
      network: 'solana',
    },
    {
      mint: 'DEMOtrlln1111111111111111111111111111111111',
      symbol: 'TRLLN',
      name: 'Trillion Cat',
      decimals: 9,
      priceUsd: 0.000082,
      pools: [{ address: 'demo-trlln-sol', dex: 'Demo DEX', baseReserve: 4_000_000, quoteReserveUsd: 328 }],
      volume24hUsd: 640,
      buys24h: 3,
      sells24h: 19,
      top10HolderPct: 88,
      mintAuthorityActive: true,
      freezeAuthorityActive: true,
      poolAgeDays: 0.4,
      network: 'solana',
    },
    {
      mint: 'DEMOairdropx11111111111111111111111111111111',
      symbol: 'AIRX',
      name: 'Airdrop X',
      decimals: 6,
      priceUsd: 0.00194,
      pools: [],
      volume24hUsd: 0,
      top10HolderPct: 97,
      mintAuthorityActive: true,
      network: 'solana',
    },
    {
      mint: 'DEMOpts11111111111111111111111111111111111',
      symbol: 'PTS',
      name: 'Points',
      decimals: 6,
      priceUsd: 0.00064,
      pools: [{ address: 'demo-pts-usdc', dex: 'Demo DEX', baseReserve: 1_500_000, quoteReserveUsd: 960 }],
      volume24hUsd: 3_100,
      buys24h: 22,
      sells24h: 51,
      top10HolderPct: 74,
      poolAgeDays: 9,
      network: 'solana',
    },
    {
      mint: 'SKRb1n1111111111111111111111111111111111111',
      symbol: 'SKR',
      name: 'Seeker',
      decimals: 6,
      priceUsd: 0.11,
      pools: [{ address: 'demo-skr-usdc', dex: 'Demo DEX', baseReserve: 21_800_000, quoteReserveUsd: 2_398_000 }],
      volume24hUsd: 1_800_000,
      top10HolderPct: 31,
      poolAgeDays: 120,
      network: 'solana',
    },
  ],
}

export const DEMO_MAX_AGE_MS = DAYS
