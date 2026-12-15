# Submission checklist

Mapped one-to-one to the listing's requirements. Nothing here is optional.

## Hard gates

- [x] Built from the official template: `npx solana-mobile@latest create realize --template gh:solana-mobile/templates/mobile/expo-kit-minimal` (recorded in the README).
- [x] Native Android. Expo + React Native, no Bubblewrap, no webshell, no PWA.
- [x] Connect **and** sign work on a device the judge installs: Seeker Connect → wallet approval → arm a plan → signature returned. Connect is proven on hardware (v1.0.5, Phantom). The signature half is proven in the fifth recording (136 s, v1.0.13): on the Nokia, an empty wallet kept connected, the demo position armed, Phantom's **Sign message** sheet showed the memo, and Realize returned **"Exit plan armed. Signed a memo message with your wallet. This was a demo position, so no watcher was armed."** with signature `3CmiH2gttw…PiEqvQWJ5a`. Nothing was broadcast and no SOL was spent.
- [x] `CG_KEY` is only in `server/.dev.vars` and the Worker's own secret. The header _name_ appears in server code; the key must appear nowhere. Check the APK with `scripts/verify-apk.ps1` (it reads the key from `.dev.vars` and searches the bundle and dex), and check history with `git log --all -S"<first 8 characters of the key>"`, which must print nothing. Neither API key is a repository secret, a workflow input or an Actions variable: both are set in the Cloudflare dashboard, so no workflow on the repo can read them out. `git log --all -S"<RPC key>"` also prints nothing, and `.dev.vars` is untracked and ignored.
- [x] CoinGecko data attributed on the portfolio, the token screen and the About screen.
- [x] Deployed and pointed at mainnet: https://realize-proxy.topmemberdidit.workers.dev (`/health` → `{ok, coinGeckoKey, kv}`; `/v1/token/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` returns live pools).
- [x] One track only. This is the Solana Mobile track, not Consumer Apps.
- [x] Releases signed with one project key, held only in Actions secrets, so a phone can install a newer version over an older one. The gate asserts the APK's signer SHA-256 (`REALIZE_CERT_SHA256`) and fails on a mismatch instead of shipping an APK that cannot upgrade.

## Deliverables

- [x] Public GitHub repo: https://github.com/topmember-build/realize
- [x] APK on a GitHub Release, linked from the README: https://github.com/topmember-build/realize/releases/tag/v1.0.14 (`realize-cfb0fe9.apk`, 106,587,809 bytes, sha256 `80d7cf40fac377e9ba01ec31a7265c2a1bffd1cccf209983190a0e962e2d1864`). Gates re-run on the artifact itself: package `com.realize.mobile`, versionCode 14 / versionName 1.0.14, arm64-v8a + armeabi-v7a + x86_64, 30 native libraries in the 32-bit folder, v2 signature, **signer SHA-256 `3ed4bf299690090e1bd355a386aa39ae6c735bfb3db16997e3d0f6da989229fe` - the stable release key**, bundle contains the live proxy URL and this version's copy, no credential in the bundle. v1.0.13's tag and release are deleted, so there is one download to choose and every build from here installs over it.
- [ ] Demo video, ≤3 minutes, public link, shows the wallet flow. Cut to 2:25 — 21 scenes, ten design cards, one measured line per scene with the air either side checked; the timings, the narration and the sound cues are in `docs/DEMO-SCRIPT.md`. Waiting on the voice-over.
- [x] README with setup steps, `.env.example`, "How CoinGecko API is used", "How Solana Mobile is used".
- [ ] 2–4 screenshots or GIFs in `docs/screenshots/`, and the demo video link in the README — both need a phone, neither has been rendered yet.

## Verified against the live deployment (not a local shim)

Everything below was run against `https://realize-proxy.topmemberdidit.workers.dev` on 2026-12-13 and 2026-12-14.

- `GET /health` → `{ok:true, coinGeckoKey:true, kv:true, rpc:"configured"}`. The RPC is reported as a state, not a host: the endpoint's query string carries the key and its host names the provider.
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
- **The connect round trip completed on the Nokia (v1.0.5, 86.9 s recording).** With Phantom and Fake Wallet both installed, tapping **Connect with Seeker** raised the SDK sheet and Android's **Open with** chooser. Choosing Phantom opened its splash and then its approval sheet at ~0:40; the sheet carried a red **"This app's identity could not be verified"** banner because `realize.app` publishes no Digital Asset Links. After approving, Realize returned at ~0:44 with the wallet row **`CPqSW…AypKS`**, the empty-wallet card, and a working **Disconnect** — the wallet stayed connected while About was opened. This proves association, authorize and the return leg on 32-bit hardware.
- **Why the earlier 103 s recording dead-ended.** The phone was low on battery and Phantom was killed during the 30 s association window before it could approve, so Realize timed out with the SDK's "We can't find your Seeker" card. On charge, the same build completed. v1.0.9 keeps the proven v1.0.5 transport and adds a demo-position mode so an empty connected wallet can still reach the signing flow.
- **The third recording (54.7 s, v1.0.10) found a defect the tests could not.** Phantom approved, Realize returned with `CPqSW…AypKS` connected, and then printed **"Live data unavailable - fetch failed: Fetch request has been canceled"** above the demo portfolio: the DEMO badge sat under a real address, so it read as if that wallet owned seven positions. The 30 s client timeout had expired while the Worker read the wallet. Fixed across v1.0.11 (60 s + one warm retry, and a **Couldn't read this wallet** card instead of demo numbers), v1.0.12 (both token programs read at once; the live empty-wallet read fell from 13.2 s to 0.74 s) and v1.0.13 (`/health` reports the RPC as a state, not a host).
- **v1.0.14 is the submission build.** v1.0.9 added demo-while-connected, pointed `identity.uri` at the Worker origin, and the proxy now serves `/.well-known/assetlinks.json` with the release certificate. v1.0.10 fixed the demo position links to carry `?demo=1` and made demo arming sign a fee-free memo message, so a zero-SOL wallet does not have to sign a transaction it cannot pay for. v1.0.11 was driven by a phone recording in which a freshly connected wallet sat on a spinner and then wore demo numbers under the real address: the first read of a new wallet now gets 60 s plus one short warm retry, and a failed read under a connected wallet shows **Couldn't read this wallet** with a retry and the demo link instead of pretending demo positions are that wallet's. v1.0.12 removed one of the two sequential RPC round trips from that read (both token programs are queried at once); the live empty-wallet read went from 13.2 s to 0.74 s. v1.0.13 stopped `/health` naming the paid RPC host. v1.0.14 came from the fourth recording, where the phone failed to resolve the Worker's hostname: a DNS/network failure now gets the same one retry as a timeout, the failure copy no longer blames a slow read, and the retry button keeps its label instead of becoming an unlabelled spinner. The arm path is unchanged from v1.0.13 — the build the signature was recorded on — so v1.0.14's diff is the failure path, its copy and one button label.
- **Still open on a device:** the watcher trigger with a live position (needs funds), the airplane-mode reload, and the demo voice-over (the silent master and its score are cut). Everything else in `docs/DEVICE-QA.md` has now been run on the Nokia.
- **The fourth recording (100.9 s, v1.0.13) closes the install, connect and demo checks.** On the same Nokia: the release installs; Connect routes through Android's chooser to Phantom, whose connect sheet now names `realize-proxy.topmemberdidit.workers.dev` and no longer carries the red identity warning; approving returns the wallet row `CPqSW…AypKS`. The first live read failed with `java.net.UnknownHostException: Unable to resolve host "realize-proxy.topmemberdidit.workers.dev"` (the phone's DNS, not the Worker), and the new card said so, kept the wallet connected and offered both a retry and the demo. Tapping through gave **Demo portfolio · wallet connected** with the honest banner, the USD C demo token with a working slider and pool depth, and About with the CoinGecko attribution. The recording ends before **Arm exit plan**, so the signature gate stays open.
- **The fifth recording (136 s, v1.0.13) closes the signature gate.** Same Nokia, same empty wallet `CPqSW…AypKS`. A demo position (USD C) was armed: at **1:56** Phantom's **Sign message** sheet named `realize-proxy.topmemberdidit.workers.dev` and showed the memo `realize:exit:v1:EPjFWdd5…:USDC:target=925USD:at=…` for Account 1 on Solana. **Confirm** returned to Realize at **2:00**, which read **Exit plan armed. Signed a memo message with your wallet. This was a demo position, so no watcher was armed.** with signature `3CmiH2gttw…PiEqvQWJ5a`. A fee-free message signature is the point: a wallet with no SOL can prove intent, nothing is broadcast, and the screen says so.
- **What tests do prove** (`features/realize/token-screen.test.tsx`, `home-screen.test.tsx`, `server/src/*.test.ts`, 116 tests total): both screens mount and render, the demo numbers print, a live empty wallet shows "nothing we can price" rather than an error, a failed read under a connected address shows the retry card instead of demo numbers, a demo position opens the token screen with `?demo=1`, choosing a target changes the armed threshold, arming a live position calls `signTransaction` once (never `sendTransactions`), arming a demo position calls `signMessages` and no watcher, a refused connect becomes a typed message rather than a console warning, a failed connect with `no-wallet-found` turns into the install card, and `/health` never repeats the RPC key or host. The transport itself — MWA handing the memo to a wallet app — is the part no test here can reach.
- The five screenshots in `docs/screenshots/` were pulled from the fifth recording on the device, not rendered from a simulator.

## The device pass to run before submitting

Executed on 2026-12-14 on a Nokia 2.3 (TA-1206, Android 11, 32-bit OS): fresh install, demo wallet offline, Connect → Phantom approved, empty-wallet state, demo-while-connected, the token screen and slider, and **arming a demo plan through Phantom's Sign message sheet**. Recordings two through five in the evidence log cover those. Still to run: **airplane-mode reload** and the **watcher trigger** (which needs a funded position). This is the script that turns the remaining boxes above into evidence.

1. Fresh install of the release APK.
2. Open → demo wallet renders both numbers, no network needed.
3. Connect → Phantom approves; address appears (the wallet may be empty).
4. Empty wallet → **Explore the demo with this wallet** → demo positions with the wallet still connected.
5. Open the worst token → drag the slider end to end.
6. Ask Jupiter for a quote (or show the graceful failure).
7. Arm the plan → approve → signature returned, screen says signed and not broadcast; no watcher is stored for a demo position.
8. Trigger a watcher push on a live position and tap it → deep link lands on the token.
9. Airplane mode → labelled demo fallback, no crash, no infinite spinner.

## Things that disqualify, check twice

- A key in the APK or the repo history. Rotate the key if it ever touched a commit.
- A README claim that is not in the running build ("uses MWA", "uses CoinGecko").
- A template with a new skin only — this app computes a number the template does not.
- A video with no wallet flow.
- The same project entered in two tracks.

## The two sentences that should be in the video and the README

> Realize prices a **full exit**, not a last trade. For the long tail, the number a wallet shows is not the money you can leave with.
