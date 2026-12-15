<div align="center">

# Realize

**Your wallet tells you what your tokens are worth. It cannot tell you what you would get for them.**

[![Android APK](https://github.com/topmember-build/realize/actions/workflows/android-apk.yml/badge.svg)](https://github.com/topmember-build/realize/actions/workflows/android-apk.yml)
[![Deploy API](https://github.com/topmember-build/realize/actions/workflows/deploy-api.yml/badge.svg)](https://github.com/topmember-build/realize/actions/workflows/deploy-api.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2fe3c4.svg)](LICENSE)
[![Android 7.0+](https://img.shields.io/badge/android-7.0%2B-2fe3c4.svg)](#device-support)
[![Data: CoinGecko](https://img.shields.io/badge/data-CoinGecko-2fe3c4.svg)](https://www.coingecko.com/en/api)
[![Solana Mobile](https://img.shields.io/badge/solana-mobile-2fe3c4.svg)](https://solanamobile.com)

[**Download the APK**](https://github.com/topmember-build/realize/releases/latest) ·
[Live proxy](https://realize-proxy.topmemberdidit.workers.dev) ·
[Demo script](docs/DEMO-SCRIPT.md) ·
[Submission notes](docs/SUBMISSION.md)

</div>

<p align="center">
  <img src="docs/screenshots/portfolio.png" width="230" alt="Portfolio: $18,535.88 on paper, $6,065.16 realizable" />
  <img src="docs/screenshots/slider.png" width="230" alt="A position's liquidity slider with pool depth and fees underneath" />
  <img src="docs/screenshots/armed.png" width="230" alt="Exit plan armed after Phantom signed a memo message" />
</p>

<p align="center"><sub>Captured on the Nokia 2.3 the release is tested against. Not a mockup.</sub></p>

A wallet value is `balance × last price`. That number is correct right up until you try to sell. Realize prices the
**exit** instead: it takes the tokens you actually hold, the CoinGecko price, and every Solana pool CoinGecko indexes,
then simulates selling the whole position into those pools — deepest first, fee-adjusted — and reports what would
land in your wallet.

For deep markets the two numbers converge. For the long tail they do not. That gap is the product.

> **Demo wallet on first launch:** `$18,535.88` on paper, `$6,065.16` in practice, a 67% gap. Seven positions,
> three of them overstated, one with no exit at all. That is the whole app in one screen.

---

## Contents

- [The problem](#the-problem)
- [What it does](#what-it-does)
- [How the number is built](#how-the-number-is-built)
- [Architecture](#architecture)
- [Run it](#run-it)
- [Tests and CI](#tests-and-ci)
- [Security model](#security-model)
- [Device support](#device-support)
- [CoinGecko API usage](#coingecko-api-usage)
- [Solana Mobile usage](#solana-mobile-usage)
- [Limitations](#limitations)
- [What's next for Realize](#whats-next-for-realize)
- [Repository layout](#repository-layout)
- [License](#license)

## The problem

The price you see is the **last trade**. Your exit is the **next one**, and it is priced by the pool you sell into.
On a thin pool a position that claims \$8,200 returns \$164, and nothing in the wallet says so. People borrow against
that number, plan rent around it, decide whether to keep working for a token because of it.

The price of a token is public and free. The price of _your exit_ is not shown anywhere, because it depends on your
size and on depth that no wallet queries. Answering it means reading pools, modelling the sale, and showing the
working — which is a job for an app, not a dashboard.

Realize answers one question:

> **If I sold today, what would actually land in my wallet?**

## What it does

|                                   |                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Two numbers, one screen**       | Paper value next to realizable value, with the gap stated in plain language instead of hidden in a tooltip.                                                                                                                                                                                                                                       |
| **The liquidity slider**          | Drag from 10% to 100% of a position and watch the dollars evaporate. The argument is a thumb gesture, not a chart.                                                                                                                                                                                                                                |
| **Plain-language risk**           | No indexed exit, you are larger than the pool, more than a day of volume, top ten wallets hold 88%, mint authority still live, freeze authority still live. Each line says what it means for a sale.                                                                                                                                              |
| **An exit plan with your target** | Pick the share of paper value that would make selling worth it — 25%, 50%, 75% — and arm it. Arming asks Seeker Connect / MWA to sign a memo. Demo positions use a fee-free message signature; live positions sign a memo transaction without broadcasting. The signature is not stored, and the proxy re-prices the position every five minutes. |
| **A second opinion**              | Ask a live Jupiter route what it would pay for the same sell, and see whether the pool-based estimate was optimistic.                                                                                                                                                                                                                             |
| **A demo wallet that behaves**    | A judge with an empty wallet sees the full product in five seconds, labelled `DEMO` on every screen. Connect your own and the same two numbers appear for the tokens you hold.                                                                                                                                                                    |

## Demo

▶ **[Watch the 2:25 cut on YouTube](https://youtube.com/shorts/QE2_kVcf11U)** — vertical, narrated, with sound. YouTube displays the duration as 2:26.
**Launch post on X:** [@0x_valid — Realize](https://x.com/0x_valid/status/2132833731635269763).

The 2:25.2 master (30 fps, 1080×1920) was recorded on the Nokia 2.3 from the release APK: the demo wallet's two numbers, the same
wallet with nothing priceable, the demo portfolio, a position's exit detail pool by pool, the target,
Phantom signing the memo, and the armed plan. Ten design cards carry the argument between the shots.

- **One line per scene**, with the exact in/out times, the length the scene holds and the air left over, is
  in [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md).
- That table is **generated from the cut** by `scripts/demo/vo.mjs`, which measures every line in syllables
  and fails the build if a line cannot fit its scene — or if a scene holds more than 1.8 s of silence
  after its line. The narration cannot drift from the picture in either direction.
- The picture is cut by `scripts/demo/build.mjs`, the sounds are synthesised from `timeline.json`, and the
  masters are never committed.

## How the number is built

For each position:

```text
paperUsd = balance × coingecko onchain price

realUsd  = Σ  sell into indexed pools, deepest first
           out = quoteReserve × (sell × (1 − fee)) / (baseReserve + sell × (1 − fee))
```

- Pools come from CoinGecko's onchain pools endpoint, capped at the six deepest for a given token.
- CoinGecko reports `reserve_in_usd` rather than raw reserves, so the model assumes the standard 50/50 value split of
  a constant-product pool: `quoteReserveUsd = reserve_in_usd / 2`, `baseReserve = quoteReserveUsd / price`.
- A sale is capped at 99.9% of a pool's base reserve. Whatever the pools cannot absorb is reported as **unsold**,
  never as money.
- Proceeds are capped at paper value, so a broken pool cannot invent dollars.
- `safeExitPct` is the largest sale that keeps price impact under 2%.
- A token CoinGecko flags as a honeypot is priced at **\$0**. A token you cannot sell has no exit, whatever the last
  trade says.

All of it lives in [`lib/realize/model.ts`](lib/realize/model.ts) as pure functions, shared by the app, the proxy and
the tests. **This is an estimate, not a quote** — the README, the UI and the About screen all say so.

### Check it against a real wallet

```bash
cd server && npm install
npm run check:live -- 51yZyDSnec4xnUv7XLRVYcDyV4x3wUtzrDcRaYbmQU5j
```

That runs token lookup, balances, pools and the exit model against live CoinGecko and Solana RPC — the same code path
the app uses, no mocks. Snapshot taken 2026-12-15T13:05:23Z: the wallet above reports **\$87,353,929.46 on paper,
\$6,256,820.40 realizable (−92.84%)**: its 9.35T BONK is \$16.95M on paper and **\$131k** if sold into the deepest six
BONK pools CoinGecko indexes. Live prices move, so reproduce the snapshot rather than comparing exact dollars later.

## Architecture

```text
┌──────────────────────────────┐        ┌────────────────────────────────────┐
│  Android app (Expo / RN)     │        │  Cloudflare Worker (Hono)          │
│                              │        │                                    │
│  portfolio → token → plan    │  HTTPS │  /v1/portfolio   balances + prices │
│  lib/realize/model.ts  ──────┼───────▶│  /v1/token/:mint pools + info      │
│  ── the same model ──        │        │  /v1/watch       arm, cron, poll    │
│                              │        │  /v1/watches     public, sanitised   │
│  Seeker Connect / MWA        │        │                                    │
│  signMessages / signTx memo  │        │  KV: caches, per-rule plans         │
└──────────────────────────────┘        │  secrets: CG_KEY, SOLANA_RPC_URL   │
                                        └────────────┬───────────────────────┘
                                                     │
                                    CoinGecko Onchain │ Solana JSON-RPC
```

The app never holds a credential and never talks to CoinGecko directly. The model is one TypeScript module imported by
both sides, so the app and the watcher run the same function over the same snapshot shape. The watcher uses the rule as
stored by the Worker (with position size kept server-side); it is still an estimate, not an independent price feed.

| Path                | What lives there                                                                |
| ------------------- | ------------------------------------------------------------------------------- |
| `app/`              | Expo Router screens: portfolio, token detail, about                             |
| `features/realize/` | Hero, slider, signals, arming flow                                              |
| `lib/realize/`      | The model, formatting, demo wallet, API client — shared with the server         |
| `server/`           | Hono proxy + watcher on Cloudflare Workers, with its own tests                  |
| `scripts/`          | Android SDK bootstrap, APK verifier, Fake Wallet installer, demo pipeline       |
| `docs/`             | Demo script, captions, YouTube notes, device QA, submission notes, architecture |

## Run it

Requires Node 20+, a JDK 17 and the Android SDK. On Windows the first two come from a script that needs no admin
rights and survives a dropped connection:

```bash
powershell -ExecutionPolicy Bypass -File scripts/install-android-sdk.ps1
powershell -ExecutionPolicy Bypass -File scripts/install-fakewallet.ps1   # with a device attached
```

**1 · CoinGecko key and the proxy**

```bash
cd server
npm install
cp .dev.vars.example .dev.vars   # paste the key
npm run probe                    # which endpoints your plan can actually reach
npm run dev                      # http://localhost:8787
```

Deploy it with the **Deploy API** workflow, or `npm run deploy`. The app only ever knows the resulting HTTPS URL.

**2 · The app**

```bash
npm install
cp .env.example .env             # EXPO_PUBLIC_REALIZE_API=http://10.0.2.2:8787
npm run android
```

`EXPO_PUBLIC_REALIZE_API` is baked into the JS bundle at build time, so set it before building for a real phone.

**3 · The APK**

The fastest path is CI — the runner already has the SDK, NDK and CMake. Push a `v*` tag: the workflow typechecks,
runs the full suite, prebuilds, signs, verifies and attaches `realize-<sha>.apk` to the release.

Locally, with the NDK downloaded on first use:

```bash
npm run android:build && cd android && ./gradlew assembleRelease
powershell -ExecutionPolicy Bypass -File scripts/verify-apk.ps1 -Apk android/app/build/outputs/apk/release/app-release.apk
```

Current release: [1.0.14](https://github.com/topmember-build/realize/releases/latest), 106.6 MB, minSdk 24, arm64-v8a

- armeabi-v7a + x86_64. Every build from here installs over it without an uninstall.

## Tests and CI

`npm test` runs **130 tests** across 23 suites in the app and the proxy: both screens mount and render, the demo numbers print, a
live empty wallet shows _nothing we can price_ rather than an error, a failed read under a connected address shows the
retry card instead of demo numbers, choosing a target changes the armed threshold, arming a live position calls
`signTransaction` once and never `sendTransactions`, arming a demo position calls `signMessages` and arms no watcher, a
refused connect becomes a typed message, `/health` never repeats the RPC key or host, the watcher reuses
`realizePosition` (honeypots never fire), watch responses never contain the memo signature or position size, legacy
rules migrate per key, malformed inputs are rejected and upstream errors stay generic.

```bash
npm run ci        # typecheck → lint → format → tests → prebuild
```

| Workflow        | Trigger           | Gate                                                                                   |
| --------------- | ----------------- | -------------------------------------------------------------------------------------- |
| **CI**          | push main / PR    | typecheck, lint, format check and all 130 tests; never builds or publishes an APK      |
| **Android APK** | `v*` tag          | typecheck, lint, format, tests, prebuild, sign, ABI check, bundle scan, release upload |
| **Verify APK**  | manual / PR       | installs the artifact, asserts package, versionCode, ABIs and signer SHA-256           |
| **Deploy API**  | manual / `v*` tag | deploys the Worker and asserts `/health`; not triggered by pushes to `main`            |

Three production-only defects were found by testing on the phone rather than in CI, and each one is written up in
[`docs/SUBMISSION.md`](docs/SUBMISSION.md) with the build that fixed it.

## Security model

- **No key ships.** `CG_KEY` and `SOLANA_RPC_URL` live only as Cloudflare Worker secrets, set in the dashboard. They
  are not repository secrets, not workflow inputs, not Actions variables, so no workflow can read them out.
- **The build proves it.** `scripts/verify-apk.ps1` reads the real key from `server/.dev.vars`, then searches the JS
  bundle, the dex and the resources of the built artifact for it and exits non-zero on a hit. The Android workflow
  runs the same check before uploading; the Verify APK workflow runs it again on the artifact itself.
- **Signing is stable.** One project key, stored outside this repository. The workflow asserts the APK's signer SHA-256
  against `REALIZE_CERT_SHA256` and fails rather than shipping a build that cannot install over the previous one.
- **Arming moves no tokens.** A demo position signs a fee-free memo message with `signMessages`; a live position asks
  the wallet to sign a memo transaction without broadcasting. A wallet that lacks sign-only support falls back to
  sending that memo-only transaction, which pays the network fee and is labelled in the app. No plan transfers tokens.
- **The server stores rules, not signatures.** `POST /v1/watch` accepts the memo signature for the v1.0.14 client but
  never stores or returns it, and the position size stays server-side. The public watch API is address-keyed, not
  authenticated with a wallet signature in v1.0.14; see [Limitations](#limitations).

Found something? [`SECURITY.md`](SECURITY.md) says what is in scope, what is not, and how to report it privately.

## Device support

The release is built and tested on a **Nokia 2.3 (TA-1206), Android 11, 32-bit OS on 64-bit silicon** — the awkward
case for a modern React Native build, which is why it is the test device. `armeabi-v7a` is in the release, minSdk is
24, and the JS bundle is Hermes bytecode.

The pass/fail log, with the exact screen each step produces, is in [`docs/DEVICE-QA.md`](docs/DEVICE-QA.md).

## CoinGecko API usage

The data is the product: without pools there is no exit price.

| Endpoint                                                      | What it decides                                                                                                       |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `GET /onchain/networks/solana/tokens/multi/{addresses}`       | The price for tokens that will never appear in the 21k coin list. Batched, 30 at a time.                              |
| `GET /onchain/networks/solana/tokens/{address}/pools`         | **The whole product.** Pool depth, volume, buy/sell counts, pool age → the slippage curve.                            |
| `GET /onchain/networks/solana/tokens/{address}/info`          | Top-10 holder concentration, mint and freeze authority, honeypot flag, deployer holding. A honeypot is priced at \$0. |
| `GET /onchain/simple/networks/solana/token_price/{addresses}` | Fallback price source when the multi endpoint is unavailable.                                                         |
| `GET /onchain/networks/solana/tokens/{address}/trades`        | Wired into the probe script for sell-pressure analysis; not required by the model.                                    |

All five paths were verified against a live Analyst key on 12 Dec 2026; `npm run probe` re-checks them for any key in
under a minute.

**Attribution:** every screen that shows a number carries _Market data by CoinGecko_, linked to
[coingecko.com/en/api](https://www.coingecko.com/en/api) — portfolio, token detail and About.

## Solana Mobile usage

- Scaffolded from the official template:
  `npx solana-mobile@latest create realize --template gh:solana-mobile/templates/mobile/expo-kit-minimal`.
- Connect and sign through `@solana-mobile/seeker-connect-react-native` (Mobile Wallet Adapter compatible), so Seeker,
  Phantom and Solflare all work. Arming a demo plan asks the wallet for a fee-free `signMessages` memo signature; a live
  plan asks it to sign a memo transaction without broadcasting (with a sign-and-send fallback for wallets that lack
  sign-only support). The proxy accepts the signature for compatibility but does not store or return it.
- Balances read over JSON-RPC from both the **SPL Token** and **Token-2022** programs, which is how the long tail shows
  up at all.
- Mint and freeze authority plus decimals come from `getMultipleAccounts` with `jsonParsed`.
- Plans are re-priced server-side on a five-minute cron using the same `realizePosition` model as the app. The public
  Worker has push registration disabled in v1.0.14, so a triggered plan is surfaced by the token screen polling
  `/v1/watches` and showing `Triggered at HH:MM`; Expo push delivery is opt-in for a future wallet-authenticated build.

<p align="center">
  <img src="docs/screenshots/phantom-sign.png" width="230" alt="Phantom's sign message sheet showing the realize memo" />
  <img src="docs/screenshots/nowallet.png" width="230" alt="The card that explains a phone with no wallet app" />
</p>

## Limitations

Stated because they are real, not as a disclaimer.

- The 50/50 pool assumption is an estimate; real pools are rarely exactly balanced. The Jupiter second opinion exists
  to expose it.
- The app analyses the top 14 positions by paper value per wallet. A dust-heavy wallet is not fully priced.
- Holder concentration depends on the CoinGecko info endpoint; we show nothing rather than a guess.
- `safeExitPct` models one full sale, not a routed, time-sliced exit.
- Alerts fire on the proxy's five-minute cron, not tick by tick.
- An armed target is a fixed dollar threshold captured when you arm. It does not follow the paper price afterwards;
  re-arm if the position changes materially.
- The app keeps the last live snapshot on the phone. A failed refresh shows those real numbers with their age instead
  of silently switching a connected wallet to demo data.
- **Watch API authentication:** `/v1/watch` and `/v1/watches` are keyed by wallet address, not by a wallet signature,
  in v1.0.14. The hardened Worker discards the memo signature, strips it and the position size from responses, validates
  inputs, adds best-effort per-isolate rate limits and sends `no-store`; anyone who knows a wallet address can still add
  or read that address's plans. True wallet-signature auth needs a new APK, which is why the proxy was hardened without
  rebuilding the v1.0.14 APK asset.
- **No pushes on the public Worker:** push registration is closed (`PUSH_ENABLED` is unset) because v1.0.14 cannot send
  a shared secret or a wallet-bound proof. The cron still evaluates rules and stamps `lastFiredAt`; the token screen
  polls it. Expo push delivery remains opt-in for the next authenticated build.
- **Risk data can fail closed:** risk fields are cached with a 24 h last-known-good fallback; on a cold cache a
  CoinGecko info failure makes the token unavailable rather than assuming it is safe.
- **Live fallback can cost a fee:** live positions on wallets without sign-only memo support fall back to
  `sendTransactions`; that memo-only transaction is broadcast and pays the network fee (no token transfer), and the app
  labels it with an explorer link. Demo positions always use fee-free `signMessages`.

## What's next for Realize

The strict reverse-engineering audit split its findings into what the live Worker could fix without touching the
installed APK and what needs a new signed build or a funded device pass.

**Fixed in the live Worker on 2026-12-15 — done, with the v1.0.14 APK asset unchanged:**

- the watcher runs the shared `realizePosition` model, so honeypots never fire, a zero target fires only on a positive
  exit, and paper-value caps match the app;
- `/v1/watch` and `/v1/watches` validate inputs, cap request bodies, return generic upstream errors, send `no-store`,
  allow only configured browser origins and strip the memo signature and position size — the server never stores
  `armedSignature`, and rules moved to per-rule KV keys with a `watches:v1` migration;
- push registration returns 403 (`PUSH_ENABLED` unset) while the cron still stamps `lastFiredAt` for the app's poll;
- CoinGecko risk retries and fails closed with a 24 h last-known-good fallback, and poisonable `tok:` cache entries are
  bypassed via `tok:v2:`;
- pool volume, buy/sell counts and age come from the top six returned pools, with age measured from the deepest pool;
- CI now runs typecheck, lint, format check and 130 tests across 23 suites on pushes to `main` and pull requests.

**Next APK — needs a new signed build; cannot be fixed server-side while keeping v1.0.14:**

1. **Wallet-signature auth for alerts.** Require the wallet to sign the rule payload and scope `/v1/watches` reads to
   that signed session; then stop accepting the client-supplied memo signature from the compatibility path. Until that
   build, the API remains address-keyed as described in [Limitations](#limitations).
2. **Wallet-bound push registration.** Register Expo tokens with a wallet-signed proof plus rotation and revocation,
   then set `PUSH_ENABLED=true` and `PUSH_SECRET`, re-open `/v1/push/register`, and test notification delivery and the
   `realize://token/<mint>` deep link on the phone.
3. **Gate or remove the sign-and-send fallback.** Live plans should use sign-only memo signing on supported wallets;
   any sign-and-send fallback must be an explicit consent step (it broadcasts a memo-only transaction and pays a
   network fee) or be removed.
4. **Plan management and alert history.** Add cancel, delete and edit for armed rules and a clear fired-history screen;
   today a rule can only be created and listed, with a fixed dollar threshold.

**Next device pass — no new build required, but needs a funded live position and the Nokia 2.3:**

5. **Finish hardware proof of the watcher.** Arm a funded live position, wait through a five-minute cron tick, confirm
   `Triggered at HH:MM` appears without a manual refresh, then check push delivery once the next APK re-enables it; also
   run the airplane-mode reload check.

## Repository layout

```text
app/                  Expo Router routes: portfolio, token detail, about
features/realize/     hero, liquidity slider, risk signals, arming flow
lib/realize/          model, formatting, demo wallet, API client   ← shared with the server
server/               Hono proxy + exit watcher for Cloudflare Workers, with tests
scripts/              SDK bootstrap, Fake Wallet installer, APK verifier, demo pipeline
docs/                 demo script, captions, device QA, submission notes, YouTube notes
.github/workflows/    CI, Android APK, Verify APK, Deploy API
```

## License

[MIT](LICENSE) © 2026 [Top Member](https://github.com/topmember-build).

Market data by [CoinGecko](https://www.coingecko.com/en/api). Built for the Solana Mobile **Long Tail** hackathon.
Not financial advice.
