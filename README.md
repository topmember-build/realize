# Realize

**Your wallet shows you a price. It cannot show you what you'd actually get.**

Realize is a native Android app for Seeker that prices a **full exit** — not a mid price. It takes the tokens in your wallet, the CoinGecko price, and every Solana pool CoinGecko indexes, then reports what your balance would return after slippage and fees. For deep markets the two numbers match. For the long tail they rarely do, and that gap is the product.

> Demo wallet on first launch: **$18,535.88 on paper, $6,065.16 in practice.** That is the eight-second version of the whole app.

Track: **Long Tail — Seeker Mobile Apps with CoinGecko Data** (Solana Mobile).

**[Download the APK](https://github.com/topmember-build/realize/releases/latest)** · Android 7.0+ · arm64, 32-bit ARM and x86_64 · opens on the demo wallet, connect Seeker / Phantom / Solflare to price your own.

Live pricing proxy: `https://realize-proxy.topmemberdidit.workers.dev` — open the bare URL for an index, or `/health` for `{ok, coinGeckoKey, kv, rpc}`.

<p align="center">
  <img src="docs/screenshots/portfolio.png" width="235" alt="Demo portfolio: $18,535.88 on paper, $6,065.16 realizable" />
  <img src="docs/screenshots/slider.png" width="235" alt="A position's liquidity slider with pool depth and fees underneath" />
  <img src="docs/screenshots/armed.png" width="235" alt="Exit plan armed after Phantom signed a memo message" />
</p>

The three frames above are the app on the Nokia 2.3 the APK is tested on, not a mockup.

---

## The problem

A wallet value is `balance × last price`. That is a fine number until you try to sell. On a thin pool, a position that says $8,200 returns $164, and the wallet never warns anyone. People borrow against that number, plan rent around it, and quit jobs over it.

The top 100 assets have enough liquidity that paper and real are the same. The hackathon is called **Long Tail** for a reason: 51M+ onchain tokens, most with pools you could drain with a $300 sell. That is where the displayed number stops being money.

Realize answers one question, in the one place the answer matters:

> **If I sold today, what would actually land in my wallet?**

## What it does

- **Two numbers, one screen.** Paper value and realizable value, with the gap called out in plain language.
- **The liquidity slider.** Drag from 10% to 100% of your position and watch the dollars evaporate. This is the argument, and it is a thumb gesture.
- **Plain-language risk, not a chart.** No indexed exit, you are bigger than the pool, more than a day of volume, top ten wallets hold 88%, mint authority still live, freeze authority still live, pool is four hours old.
- **Arm an exit plan, with a target you choose.** Sign a memo through Seeker Connect / MWA (signed, not broadcast, so it costs nothing), pick the share of paper value that would make selling worth it — 25%, 50% or 75% — and the proxy re-prices the position every five minutes. Armed plans stay visible on the portfolio, so the loop survives leaving the token screen.
- **Second opinion.** Ask a live Jupiter route what it would pay for the same sell, and see whether our pool-based estimate was optimistic.
- **Demo wallet built in.** A judge with an empty wallet still sees the product in five seconds.
- **A phone with no wallet app is told why.** When the wallet transport answers _no wallet found_, the card names the two stores, keeps a retry, and leaves the demo wallet running. The SDK's own "We can't find your Seeker" sheet can still appear first; the card is what remains after it closes. v1.0.7 asked the transport before the tap, but that build closed on Connect on a Nokia 2.3 (see `docs/SUBMISSION.md`); the pre-flight was removed in v1.0.8 and connect was returned to the v1.0.5 path that opened Phantom on the same phone. v1.0.9 keeps that path and lets a connected wallet with nothing priceable explore the demo with the wallet still attached, so arming a plan can still prove a signature.

## Why it only makes sense on a phone

- The core loop is a **notification**: you cannot watch a chart for the hour when an exit becomes possible. Alert → tap → approve in the wallet → plan signed.
- The wallet is on the phone, and signing goes through **Seeker Connect / Mobile Wallet Adapter**.
- The hero interaction is a **dragged slider**, not a hover tooltip.

## How the number is made

For each position:

```
paperUsd = balance × coingecko onchain price
realUsd  = Σ sell into indexed pools, deepest first
           out = quoteReserve × (sell × (1 − fee)) / (baseReserve + sell × (1 − fee))
```

- Pools come from CoinGecko's onchain pools endpoint, capped at the six deepest.
- CoinGecko reports `reserve_in_usd` rather than raw reserves, so we assume the standard 50/50 value split of a constant-product pool: `quoteReserveUsd = reserve_in_usd / 2`, `baseReserve = quoteReserveUsd / base_token_price_usd`.
- A sale is capped at 99.9% of a pool's base reserve. Anything the pools cannot absorb is reported as unsold, never as money.
- Proceeds are capped at paper value so a broken pool cannot invent dollars.
- `safeExitPct` is the largest sell that keeps impact under 2%.
- CoinGecko's honeypot flag, mint/freeze authorities and deployer holding feed the risk list. A token flagged as a honeypot is priced at **$0**: a token you cannot sell has no exit, whatever the last trade says.

Everything lives in [`lib/realize/model.ts`](lib/realize/model.ts) as pure functions, shared by the app, the proxy and the tests.

**This is an estimate, not a quote.** The README, the UI and the About screen all say so.

### Check it against a real wallet

```bash
cd server
npm run check:live -- 51yZyDSnec4xnUv7XLRVYcDyV4x3wUtzrDcRaYbmQU5j
```

That runs token lookup, balances, pools and the exit model against live CoinGecko and Solana RPC. The wallet above reports **$88,707,814 on paper, $6,497,098 realizable (−92.7%)** — its 9.3T BONK is $17.75M on paper and **$136k** if sold into the deepest BONK pools CoinGecko indexes. Same code path the app uses; no mocks.

## How the CoinGecko API is used

The data is the product: without pools there is no exit price.

| Endpoint                                                      | What it decides                                                                                                                                                      |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /onchain/networks/solana/tokens/multi/{addresses}`       | The price for tokens that will never appear in the 21k coin list. Batched, 30 at a time.                                                                             |
| `GET /onchain/networks/solana/tokens/{address}/pools`         | **The whole product.** Pool depth, volume, buy/sell counts, pool age → the slippage curve.                                                                           |
| `GET /onchain/networks/solana/tokens/{address}/info`          | Top-10 holder concentration, mint and freeze authority, honeypot flag and deployer holding. A honeypot is priced at $0, because a token you cannot sell has no exit. |
| `GET /onchain/simple/networks/solana/token_price/{addresses}` | Fallback price source when the multi endpoint is unavailable.                                                                                                        |
| `GET /onchain/networks/solana/tokens/{address}/trades`        | Wired in the probe script for sell-pressure analysis; not required by the model.                                                                                     |

All five paths above were verified against a live Analyst key (200 + recorded shapes) on 12 Dec 2026; `npm run probe` re-checks them for any key in under a minute.

CoinGecko data is attributed on every screen that shows a number: "Market data by CoinGecko", linked to `coingecko.com/en/api`.

## How Solana Mobile is used

- Scaffolded with `npx solana-mobile@latest create realize --template gh:solana-mobile/templates/mobile/expo-kit-minimal`.
- `@solana-mobile/seeker-connect-react-native` for connect and signing (Mobile Wallet Adapter compatible). Arming a plan asks the wallet to sign a memo message (`signMessages`) and never submits it: no fee, no funds move, nothing is broadcast, and an empty demo wallet still works.
- Balances read over JSON-RPC from both the SPL Token and Token-2022 programs, so long-tail tokens show up.
- Mint and freeze authority plus decimals come from `getMultipleAccounts` with `jsonParsed`.
- Alerts are re-priced server-side on a five-minute cron. Delivery is Expo push when a Firebase config is present; without one the plan is saved locally and the token screen shows when it last fired.

## Repository

```
app/              routes: portfolio, token detail, about
features/realize/ hero, slider, signals, alert flow
lib/realize/      the model, formats, demo wallet, API client   ← shared with the server
server/           proxy + exit watcher (Cloudflare Workers)
docs/             demo script, device QA, architecture
```

The API key never enters the APK. The app talks only to `server/`, which holds `CG_KEY`, caches CoinGecko responses in KV, and re-prices armed plans on a cron.

## Run it

**0. Windows one-time setup (optional, no admin).** Installs JDK 17, the Android SDK, `adb`, `sdkmanager`, build-tools, and sets `ANDROID_HOME` / `JAVA_HOME`. Downloads resume if the connection drops. Packages are unpacked from mirrored archives, so it does not depend on `sdkmanager`, which stalls on a slow link; the JDK comes from Microsoft's CDN for the same reason.

```bash
powershell -ExecutionPolicy Bypass -File scripts/install-android-sdk.ps1
```

Add the emulator, an API 35 system image and an AVD named `realize_api35` (larger download):

```bash
powershell -ExecutionPolicy Bypass -File scripts/install-android-sdk.ps1 -IncludeEmulator
```

With a device or emulator running, install the Solana Mobile Fake Wallet — the wallet judges use to test connect and sign:

```bash
powershell -ExecutionPolicy Bypass -File scripts/install-fakewallet.ps1
```

**1. CoinGecko key.** Claim the hackathon Analyst key and put it in `server/.dev.vars` (copy `server/.dev.vars.example`). Then check which endpoints your plan can reach:

```bash
cd server
npm install
npm run probe
npm run check:live   # prints one real token's paper vs real value, no browser needed
```

**2. Proxy.** Locally:

```bash
cd server
npm run dev          # http://localhost:8787
```

For the judge-facing build, deploy it once with the **Deploy API** workflow (Cloudflare Workers, free). See `server/README.md`; the app only ever knows the resulting HTTPS URL.

**3. App.**
From the repository root:

```bash
npm install
cp .env.example .env      # EXPO_PUBLIC_REALIZE_API=http://10.0.2.2:8787
npm run android           # or: npx expo run:android
```

**4. Build the APK.**

A working proxy is already deployed: **`https://realize-proxy.topmemberdidit.workers.dev`** (the bare URL lists the routes; `/health` reports `{ok, coinGeckoKey, kv, rpc}`). Point a build at your own with `REALIZE_API_URL`.

The proxy needs one secret that is **not** in this repository and not in CI: `SOLANA_RPC_URL`, set once in the Cloudflare dashboard (Worker → Settings → Variables and Secrets). Runbook: `server/README.md`.

The app ships with a labelled demo wallet, so a build is useful before the proxy is deployed. The fastest path is CI — the runner already has the Android SDK, NDK and CMake:

1. Push the repo to GitHub.
2. Settings → Secrets and variables → Actions → Variables → `REALIZE_API_URL` = your deployed worker URL.
3. Actions → **Android APK** → Run workflow, or push a `v*` tag to attach the APK to a release.

The workflow typechecks, runs the full test suite, prebuilds, and uploads `realize-<sha>.apk`.

Releases are signed with one project key so a phone can upgrade in place: `plugins/with-release-signing.js` reads `REALIZE_KEYSTORE`, `REALIZE_STORE_PASSWORD`, `REALIZE_KEY_ALIAS` and `REALIZE_KEY_PASSWORD`, and the workflow writes the keystore from a GitHub secret into the runner's temp dir. The gate then asserts the APK's signer SHA-256 against `REALIZE_CERT_SHA256`; a mismatch fails the build rather than shipping an APK that cannot install. No key material is in this repository, and a build without those secrets still works on the debug key — it just will not upgrade an installed copy.

Before handing an APK to anyone, run the gate: `powershell -ExecutionPolicy Bypass -File scripts/verify-apk.ps1 -Apk path\to\app-release.apk`. It prints the package, ABIs and signature, then searches the JS bundle, dex and resources for the real `CG_KEY` from `server/.dev.vars` (not a guess) and exits non-zero if it finds it.

Locally (needs the SDK from step 0, plus a multi-hundred-MB NDK download the first time):

```bash
npm run android:build        # expo prebuild
cd android && ./gradlew assembleRelease
```

`EXPO_PUBLIC_REALIZE_API` is baked into the JS at build time, so set it in `.env` (or pass it in the environment) before building for a real phone.

**Download:** [Realize 1.0.14 APK](https://github.com/topmember-build/realize/releases/latest) - install it, allow installs from this source, and it opens on the demo wallet. Android 7.0+, arm64, 32-bit ARM and x86_64. Later versions install over it without an uninstall.

Add a `google-services.json` from Firebase if you want production Expo push on Android; without it the app still works and shows alerts as saved locally.

## Demo video

A 59.9-second cut, recorded from the release APK on a Nokia 2.3 (Android 11): the demo wallet's two
numbers, the same wallet with nothing priceable, the demo portfolio, a position's exit detail, the
target and the **Arm exit plan** card, Phantom signing the memo, and the armed plan. Six design cards
carry the argument between the shots. The narration is recorded by the author; the shot-for-shot
script, the motion and the fifteen sound cues are in [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md).
The masters are built by `scripts/demo/` and are never committed.

The exact device pass, with pass/fail rows and the captures each step produces, is in [`docs/DEVICE-QA.md`](docs/DEVICE-QA.md).

## Honest limitations

- The 50/50 pool assumption is an estimate; real pools are rarely exactly balanced. The Jupiter second opinion exists to expose it.
- We analyse the top 14 positions by paper value per wallet. A dust-heavy wallet is not fully priced.
- Holder concentration depends on the CoinGecko info endpoint; we show nothing rather than a guess.
- `safeExitPct` models one full sale, not a routed, time-sliced exit.
- Alerts fire on the proxy's 5-minute cron, not tick-by-tick.
- An exit target is a fixed dollar threshold captured when you arm, and the three choices are shares of paper value at that moment. It does not follow the paper price afterwards; re-arm if the position changes materially.
- The app keeps the last live snapshot on the phone. A failed refresh shows those real numbers with their age, instead of silently switching a connected wallet to the demo.

## Credits

Market data by [CoinGecko](https://www.coingecko.com/en/api). Built for the Long Tail hackathon, Solana Mobile track. Not financial advice.
