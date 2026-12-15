# X post

Published by [@0x_valid](https://x.com/0x_valid): https://x.com/0x_valid/status/2132833731635269763

Primary long-form post (for the blue-check account). The short version follows it.

```text
Your wallet says $18,535.88.

The pools say a full exit realizes about $6,065.16.

That gap is the whole problem with long-tail Solana tokens — and it is what Realize prices.

A price is not an exit.

Your wallet shows the last trade. Your sell is the next one — and on a thin pool, a full exit walks the price down pool by pool.

Realize runs that sale before you do:

• Paper value vs realizable value, side by side
• Drag a 10–100% slider and watch liquidity eat the dollars
• Risk in plain English: no indexed exit, position bigger than the pool, honeypot → $0
• Pick a target and arm an exit plan with one wallet memo signature

How the number is built:
Realize reads the Solana pools @coingecko indexes, deepest first, takes each pool's fee, caps what each pool can absorb at 99.9% of its reserve, and never lets exit value exceed paper value. The app and the Cloudflare Worker watcher run the same model, re-pricing live plans every 5 minutes.

Built for @solanamobile:
• Native Android, using Seeker Connect / MWA
• Tested on a Nokia 2.3 (Android 11, 32-bit)
• Android 7+, arm64 + 32-bit
• APK built and signed in CI, with 130 tests across 23 suites
• CoinGecko + RPC keys live in the Worker, never the APK
• Labelled demo wallet so an empty wallet can try everything; a real empty wallet says "Nothing we can price in this wallet"

The demo is 2:25, recorded on the Nokia 2.3. Phantom signs a memo for a demo position in an empty wallet: signed, never broadcast, no SOL spent. Live plans ask for a memo-tx signature without broadcast where the wallet supports sign-only; wallets without it fall back to sign-and-send (network fee, no token transfer).

Keeping it honest: these are estimates from pool reserves, not quotes or guarantees. Push registration is disabled on the v1.0.14 Worker; the cron still re-prices and the app polls. A funded on-device watcher trigger is still untested.

Code + APK + demo:
https://github.com/topmember-build/realize
https://github.com/topmember-build/realize/releases/tag/v1.0.14
https://youtube.com/shorts/QE2_kVcf11U

Built for the @solanamobile × @coingecko Long Tail hackathon.

#Solana #SolanaMobile #CoinGecko #Seeker #Hackathon
```

## Short version

```text
Your wallet shows the last trade. Your exit is the next one.

Realize prices what long-tail Solana bags would actually realize — pool by pool, fee by fee. Native Android for @solanamobile on @coingecko data.

Demo: https://youtube.com/shorts/QE2_kVcf11U
#Solana #Seeker
```

## Thread option

If posting as a thread instead, split the long post at each blank section:

1. The hook ("Your wallet says…" through "A price is not an exit.")
2. What the wallet shows vs what Realize runs ("Realize runs that sale…")
3. How the number is built
4. Built for Solana Mobile
5. The demo and signing nuance
6. Honest limits
7. Links and tags

## Notes

- Do not say the app "guarantees" an exit, calls the estimate a quote, or claims push notifications fired: pricing is an estimate from indexed pool reserves, and push registration is disabled on the public v1.0.14 Worker.
- Demo positions sign with fee-free `signMessages`; live positions use sign-only `signTransaction` where supported, with sign-and-send as fallback for wallets lacking sign-only support.
- Add or swap hashtags as needed, but keep the account mentions — `@solanamobile` and `@coingecko` matter more than hashtag volume.
