# Submission checklist

Mapped one-to-one to the listing's requirements. Nothing here is optional.

## Hard gates

- [x] Built from the official template: `npx solana-mobile@latest create realize --template gh:solana-mobile/templates/mobile/expo-kit-minimal` (recorded in the README).
- [x] Native Android. Expo + React Native, no Bubblewrap, no webshell, no PWA.
- [ ] Connect **and** sign work on a device the judge installs: Seeker Connect → Fake Wallet → arm a plan → signature returned (an explorer link appears when the wallet falls back to sign-and-send).
- [x] `CG_KEY` is only in `server/.dev.vars` / Worker secrets. The header *name* appears in server code; the key must appear nowhere. Check the APK with `scripts/verify-apk.ps1` (it reads the key from `.dev.vars` and searches the bundle and dex), and check history with `git log --all -S"<first 8 characters of the key>"`, which must print nothing.
- [x] CoinGecko data attributed on the portfolio, the token screen and the About screen.
- [x] Deployed and pointed at mainnet: https://realize-proxy.topmemberdidit.workers.dev (`/health` → `{ok, coinGeckoKey, kv}`; `/v1/token/BONK` returns live pools).
- [x] One track only. This is the Solana Mobile track, not Consumer Apps.

## Deliverables

- [x] Public GitHub repo: https://github.com/topmember-build/realize
- [x] APK on a GitHub Release, linked from the README: https://github.com/topmember-build/realize/releases/tag/v1.0.0 (`realize-d7f88f7.apk`, 79.4 MB).
- [ ] Demo video, ≤3 minutes, public link, shows the wallet flow. Script: `docs/DEMO.md`.
- [x] README with setup steps, `.env.example`, "How CoinGecko API is used", "How Solana Mobile is used".
- [ ] 2–4 screenshots or GIFs in `docs/screenshots/`, and the demo video link in the README — both need a phone, neither has been rendered yet.

## The demo build, verified on a clean device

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
