# Submission checklist

Mapped one-to-one to the listing's requirements. Nothing here is optional.

## Hard gates

- [x] Built from the official template: `npx solana-mobile@latest create realize --template gh:solana-mobile/templates/mobile/expo-kit-minimal` (recorded in the README).
- [x] Native Android. Expo + React Native, no Bubblewrap, no webshell, no PWA.
- [ ] Connect **and** sign work on a device the judge installs: Seeker Connect → Fake Wallet → arm a plan → signature returned (an explorer link appears when the wallet falls back to sign-and-send).
- [x] `CG_KEY` is only in `server/.dev.vars` and the Worker's own secret. The header _name_ appears in server code; the key must appear nowhere. Check the APK with `scripts/verify-apk.ps1` (it reads the key from `.dev.vars` and searches the bundle and dex), and check history with `git log --all -S"<first 8 characters of the key>"`, which must print nothing. Neither API key is a repository secret, a workflow input or an Actions variable: both are set in the Cloudflare dashboard, so no workflow on the repo can read them out. `git log --all -S"<RPC key>"` also prints nothing, and `.dev.vars` is untracked and ignored.
- [x] CoinGecko data attributed on the portfolio, the token screen and the About screen.
- [x] Deployed and pointed at mainnet: https://realize-proxy.topmemberdidit.workers.dev (`/health` → `{ok, coinGeckoKey, kv}`; `/v1/token/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` returns live pools).
- [x] One track only. This is the Solana Mobile track, not Consumer Apps.
- [x] Releases signed with one project key, held only in Actions secrets, so a phone can install a newer version over an older one. The gate asserts the APK's signer SHA-256 (`REALIZE_CERT_SHA256`) and fails on a mismatch instead of shipping an APK that cannot upgrade.

## Deliverables

- [x] Public GitHub repo: https://github.com/topmember-build/realize
- [x] APK on a GitHub Release, linked from the README: https://github.com/topmember-build/realize/releases/tag/v1.0.7 (`realize-f07ff27.apk`, 106,584,193 bytes, sha256 `7d4d41c96a21987fc17911e2ae08ee0bdece5c39a86723d787c33de311e17d22`). Gates re-run on the artifact itself: package `com.realize.mobile`, versionCode 7 / versionName 1.0.7, arm64-v8a + armeabi-v7a + x86_64, 30 native libraries in the 32-bit folder, v2 signature, **signer SHA-256 `3ed4bf299690090e1bd355a386aa39ae6c735bfb3db16997e3d0f6da989229fe` — the stable release key**, bundle contains the live proxy URL and this version's copy, no credential in the bundle. v1.0.4 (64-bit only) and v1.0.5/v1.0.6 (ephemeral debug keys, could not upgrade in place) are deleted with their tags, so there is one download to choose and every build from here installs over it.
- [ ] Demo video, ≤3 minutes, public link, shows the wallet flow. Script: `docs/DEMO.md`.
- [x] README with setup steps, `.env.example`, "How CoinGecko API is used", "How Solana Mobile is used".
- [ ] 2–4 screenshots or GIFs in `docs/screenshots/`, and the demo video link in the README — both need a phone, neither has been rendered yet.

## Verified against the live deployment (not a local shim)

Everything below was run against `https://realize-proxy.topmemberdidit.workers.dev` on 2026-12-13 and 2026-12-14.

- `GET /health` → `{ok:true, coinGeckoKey:true, kv:true, rpc:"mainnet.helius-rpc.com"}`.
- `GET /v1/token/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` → live BONK price and six indexed pools.
- `GET /v1/portfolio?wallet=<a real whale>` → **$88,707,814 on paper, $6,497,098 realizable (−92.7%)**, 14 balances, 14 priced tokens, every one with pools. Reproduce with `npm run check:live -- <wallet>` in `server/`.
- Stale-while-revalidate, measured: a warm portfolio answered in 0.84 s; after the 90 s fresh TTL, the same request answered in 0.68 s with `x-realize-cache: stale` while the refresh wrote a newer `asOf` behind it.
- `POST /v1/watch` then the **production cron** (`*/5 * * * *`) fired it: `lastFiredAt` appeared in KV about three minutes later. The watcher is not a local-only feature.
- The deployed APK's JS bundle contains the proxy URL and no CoinGecko credential (`scripts/verify-apk.ps1`, `Gate the APK` in CI).

Three production-only bugs were found this way and fixed: KV rejected a 45-second cache TTL (every portfolio request 502'd), the public Solana RPC refuses data-centre IPs (every wallet read as empty), and a cold portfolio took 27.5 s while the app gave up at 7 s.

## What has run on a real phone, and what has not

- **Rendered on hardware (2026-12-14).** Nokia 2.3 (TA-1206), Android 11, a 32-bit OS on 64-bit silicon. The first recording, 34 s on `realize-3cf4685.apk` (v1.0.5): the APK installed, launched without a crash, rendered the demo wallet (**$18,535.88 paper / $6,065.16 realizable, 67% gap, 7 positions**), scrolled the position list, opened About with the CoinGecko attribution, and tapped **Connect with Seeker**. The second recording, 27 s on `realize-f07ff27.apk` (v1.0.7): the AIRX token screen, liquidity slider, presets, "Ask Jupiter for a quote" and About all render, and Phantom was installed between the two recordings. The first build (v1.0.4) was 64-bit only and Android refused it with "App not installed"; v1.0.5 added `armeabi-v7a`, which is what made the install succeed.
- **The wallet step dead-ended on that phone.** Tapping Connect on v1.0.5 with no wallet installed showed the SDK's own sheet — "We can't find your Seeker. Make sure your Seeker wallet is set up and try again." with only Close.
- **v1.0.7 regressed Connect and is replaced by v1.0.8.** With Phantom installed on the same Nokia, v1.0.7 closed the app to the launcher within 0.2 s of tapping **Connect with Seeker**: no Phantom screen, no approval sheet, no error card, no crash dialog. v1.0.8 restores the v1.0.5 connect path — `SeekerConnectButton` stays enabled (no Compose prop update from inside its own press), no `walletAvailability()` pre-flight, identity URI back to the value that worked — and keeps only what runs after a failure (typed error messages and the no-wallet card after `no-wallet-found`).
- **The v1.0.5 APK re-installed on the same phone, with Fake Wallet added.** Third recording, 103 s: tapping **Connect with Seeker** raises the SDK sheet ("Continue in your Seeker Wallet") and Android's **Open with** chooser, because Phantom and Fake Wallet both handle the association and neither is the default. Phantom opens (splash for ~20 s, dashboard by ~60 s) — so Phantom launches and runs on this 32-bit phone, and the earlier "straight to my Phantom dashboard" was the wallet opening, not a finished authorization. Back in Realize at ~90 s the SDK sheet is still waiting; choosing Fake Wallet opens it to "Session active, awaiting requests from dApp…", and the recording stops at 103 s. In every frame Realize still shows the demo wallet. What this proves: the v1.0.5 connect path launches wallets on the Nokia and never closes Realize — the reason v1.0.8 returns to it. What it does not prove: the return leg, where a wallet approves and Realize shows its address. No approval sheet from Phantom and no completed Fake Wallet session were captured.
- **Not yet proven on a device:** a completed connect and a signature (the hard gate above), arming a plan, the exit-plans card, airplane-mode reload, and the watcher trigger. The tooling is ready: run `docs/DEVICE-QA.md` on v1.0.8 with one wallet app.
- **What tests do prove** (`features/realize/token-screen.test.tsx`, `home-screen.test.tsx`, 107 tests total): both screens mount and render, the demo numbers print, a live empty wallet shows "nothing we can price" rather than an error, choosing a target changes the armed threshold, arming calls `signTransaction` once and never `sendTransactions`, a refused connect becomes a typed message rather than a console warning, and a failed connect with `no-wallet-found` turns into the install card. The transport itself — MWA handing the memo to a wallet app — is the part no test here can reach.
- No screenshots yet; the three recordings are raw footage, not the 3-minute demo.

## The device pass to run before submitting

Partly executed on 2026-12-14 on a Nokia 2.3 (steps 1 and 10, and the old dead-end at step 4); steps 2–3 and 5–9 still need a wallet app installed on the phone. This is the script that turns the unchecked boxes above into evidence.

1. Fresh emulator with **Fake Wallet** installed and funded.
2. Install the release APK.
3. Open → demo wallet renders both numbers, no network needed.
4. Connect → Fake Wallet approves.
5. Open the worst token → drag the slider end to end.
6. Ask Jupiter for a quote (or show the graceful failure).
7. Arm the plan → approve → signature returned, plan armed.
8. Trigger a watcher push and tap it → deep link lands on the token.
9. Airplane mode → labelled demo fallback, no crash, no infinite spinner.

## Things that disqualify, check twice

- A key in the APK or the repo history. Rotate the key if it ever touched a commit.
- A README claim that is not in the running build ("uses MWA", "uses CoinGecko").
- A template with a new skin only — this app computes a number the template does not.
- A video with no wallet flow.
- The same project entered in two tracks.

## The two sentences that should be in the video and the README

> Realize prices a **full exit**, not a last trade. For the long tail, the number a wallet shows is not the money you can leave with.
