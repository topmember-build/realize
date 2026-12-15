# Hackathon submission form — ready to paste

Track: **Long Tail: Seeker Mobile Apps with CoinGecko Data**. Submit to every track separately.
Do not submit until the two placeholders (`[your X handle]` and `[paste tweet URL]`) are replaced.

## Link to Your Submission

```text
https://github.com/topmember-build/realize
```

## Tweet Link

Paste the URL of the published X post about Realize (format `https://x.com/<handle>/status/<id>`). If the post is not
live yet, publish it first — `docs/X-POST.md` has the copy. Do not put a scheduled or draft URL here.

## Public GitHub repository

```text
https://github.com/topmember-build/realize
```

## Link to your installable APK (a GitHub release works)

```text
https://github.com/topmember-build/realize/releases/tag/v1.0.14
```

## Demo video, up to 3 minutes (YouTube, Loom or X), viewable by anyone with the link

```text
https://youtube.com/shorts/QE2_kVcf11U
```

## Project name and one-line pitch

```text
Realize — what your bags are actually worth: a native Android app that prices what long-tail Solana tokens would actually realize if sold today, walking CoinGecko-indexed pools deepest-first instead of showing only paper value.
```

## What role does CoinGecko API play in your project?

```text
CoinGecko's Onchain API is the core data layer behind every number in Realize:
• /onchain/networks/solana/tokens/multi/{addresses} supplies batched prices and token metadata (30 mints per call, with /onchain/simple/networks/solana/token_price/{addresses} as fallback).
• /onchain/networks/solana/tokens/{address}/pools supplies Solana pools; the model selects the six deepest by USD reserve, plus 24h volume, buy/sell counts and pool age for the exit calculation.
• /onchain/networks/solana/tokens/{address}/info supplies honeypot flags, top-10 holder concentration, mint/freeze authority and deployer holding for plain-language risk signals.

The model walks up to six pools per token, deepest-first, using constant-product pricing with fees, capped at 99.9% of each pool's reserve and at paper value; honeypots are priced at $0. A Cloudflare Worker proxy holds the CoinGecko Analyst key so it never ships in the APK, caches responses (90 s portfolio, 600 s token, with stale fallback) and keeps the app within rate limits. CoinGecko is attributed on the portfolio, token and About screens.
```

## How does your app use Solana (Mobile Wallet Adapter or Seeker Connect)?

```text
Realize is built with @solana-mobile/seeker-connect-react-native (Seeker Connect, Mobile Wallet Adapter compatible) on Android. Connect opens the user's wallet through Android's wallet chooser (Phantom, Solflare, Backpack or Seeker) and authorises a session; the app never sees a seed phrase or private key.

The app reads SPL Token and Token-2022 balances via Solana JSON-RPC (getTokenAccountsByOwner) and mint/freeze authority plus decimals via getMultipleAccounts. Arming an exit plan creates a realize:exit:v1 memo: demo positions use fee-free signMessages, while live positions ask for a sign-only signTransaction of a memo transaction without broadcasting (with a sendTransactions fallback only for wallets that lack sign-only support: a memo-only transaction, network fee, no token transfer). A Cloudflare Worker cron re-prices live plans every five minutes using the same model as the app; push registration is disabled on the public v1.0.14 Worker, so the token screen polls /v1/watches and shows Triggered at HH:MM.
```

## Team members' X handles

```text
@[your X handle] — solo builder
```

Replace `[your X handle]` with your exact handle (including the `@`).

## Any feedback on building with CoinGecko API?

```text
CoinGecko's Onchain API covered the whole product: batched prices, indexed Solana pools and token risk from one key. Batching 30 mints per /tokens/multi call and caching kept request volume low. Three things would make it even better:

1. /pools gives reserve_in_usd without raw base/quote reserves or a pool fee tier. We therefore assume a 50/50 constant-product split and a 25 bps default fee; raw reserves and per-pool fee tiers would make exit estimates noticeably more accurate.
2. Some fields are inconsistently placed or optional (for example the DEX under relationships.dex, and nested or absent activity fields), so we wrote tolerant parsers and fail-closed risk handling.
3. Clearer per-endpoint schema examples and explicit nullability would shorten integration time.

Overall a strong, fast data foundation for an on-chain pricing product.
```

## Anything Else?

```text
Live proxy health: https://realize-proxy.topmemberdidit.workers.dev/health (confirms CoinGecko and Solana RPC are configured server-side; reports push:false).
Architecture and model notes: https://github.com/topmember-build/realize/blob/main/docs/ARCHITECTURE.md
Known limits and what's next: https://github.com/topmember-build/realize#limitations and https://github.com/topmember-build/realize#whats-next-for-realize

The v1.0.14 APK is built and signed in CI with a stable release key, tested on a Nokia 2.3 (Android 11, 32-bit), and backed by 130 tests across 23 suites. The Cloudflare Worker was hardened on 2026-12-15 without rebuilding the APK: the watcher runs the same realizePosition model as the app, watch responses omit the memo signature and position size, and push registration is closed (403) until a wallet-authenticated build. The app opens on a labelled demo wallet for empty wallets; pricing is an estimate from CoinGecko-indexed pool reserves, not a quote.
```
