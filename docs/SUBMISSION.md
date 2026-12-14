# Submission checklist

Mapped one-to-one to the listing's requirements. Nothing here is optional.

## Hard gates

- [x] Built from the official template: `npx solana-mobile@latest create realize --template gh:solana-mobile/templates/mobile/expo-kit-minimal` (recorded in the README).
- [x] Native Android. Expo + React Native, no Bubblewrap, no webshell, no PWA.
- [ ] Connect **and** sign work on a device the judge installs: Seeker Connect → Fake Wallet → arm a plan → signature returned (an explorer link appears when the wallet falls back to sign-and-send).
- [x] `CG_KEY` is only in `server/.dev.vars` and the Worker's own secret. The header *name* appears in server code; the key must appear nowhere. Check the APK with `scripts/verify-apk.ps1` (it reads the key from `.dev.vars` and searches the bundle and dex), and check history with `git log --all -S"<first 8 characters of the key>"`, which must print nothing. Neither API key is a repository secret, a workflow input or an Actions variable: both are set in the Cloudflare dashboard, so no workflow on the repo can read them out. `git log --all -S"<RPC key>"` also prints nothing, and `.dev.vars` is untracked and ignored.
- [x] CoinGecko data attributed on the portfolio, the token screen and the About screen.
- [x] Deployed and pointed at mainnet: https://realize-proxy.topmemberdidit.workers.dev (`/health` → `{ok, coinGeckoKey, kv}`; `/v1/token/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` returns live pools).
- [x] One track only. This is the Solana Mobile track, not Consumer Apps.

## Deliverables

- [x] Public GitHub repo: https://github.com/topmember-build/realize
- [x] APK on a GitHub Release, linked from the README: https://github.com/topmember-build/realize/releases/tag/v1.0.5 (`realize-3cf4685.apk`, 106,578,253 bytes, sha256 `dca0e89b6fb388884e2b01e55a064cc7f96c0267e916dc0d32fd747b97f32482`). Gates re-run on the artifact itself: package `com.realize.mobile`, targetSdk 36, arm64-v8a + armeabi-v7a + x86_64, v2 signature, every native module present in the 32-bit folder, bundle contains the live proxy URL and this version's copy, no credential in the bundle. v1.0.4 was 64-bit only and refused to install on a Nokia 2.3 (Android 11, 32-bit OS); that build is deleted so there is one download to choose.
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

## Not yet verified, and it is in the README as such

- Nothing has been rendered on a physical device or emulator: no device here, and this machine cannot run one (no virtualisation).
- The wallet flow is therefore unproven against a real wallet app. What *is* proven (`features/realize/token-screen.test.tsx`, 93 tests total): both screens mount and render, the demo numbers print, a live empty wallet shows "nothing we can price" rather than an error, choosing a target changes the armed threshold, and arming calls `signTransaction` once and never `sendTransactions`. The transport itself — Seeker Connect / MWA handing the memo to a wallet app — is the part no test here can reach.
- No screenshots, no demo video yet.

## The device pass to run before submitting

Not yet executed: no Android device has been available. This is the script that turns the unchecked boxes above into evidence.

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
