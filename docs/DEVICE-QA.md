# Device QA (30 minutes, once a phone is in hand)

Steps 1–7 and 10 (connect, empty wallet, demo-while-connected, slider, demo-memo signing, About) have run on a Nokia 2.3; the funded watcher pass, airplane-mode reload, notification deep-link tap and rotation/background checks remain. Push registration is closed on the public v1.0.14 Worker, so a triggered plan shows on the token screen via polling instead of a push. This is the shortest path that proves the remaining judge-critical paths and produces captures in the same pass.

## Before you start

- Phone: Android 7.0+, arm64 or 32-bit ARM (the APK carries both; a Nokia
  2.3-class 32-bit phone is supported).
- **Charge the phone and keep it on the charger.** A low battery cut the first
  connect attempt short: Phantom was killed while the association was open and
  Realize timed out with the SDK's "We can't find your Seeker" card.
- Install **Fake Wallet** from Solana Mobile (or Phantom / Solflare / Backpack).
  Fake Wallet needs no funds: a demo-position arm signs a memo message and broadcasts nothing; a live-position arm
  asks for a memo transaction signature without broadcasting, with a sign-and-send fallback only for wallets that lack
  sign-only support (a network fee, no token transfer). With
  two wallet apps installed, Android shows an **Open with** chooser — pick the
  wallet and tap **Always** so later attempts skip the chooser.
- Install the release APK from the latest GitHub Release. Allow installs from
  this source when prompted.
- Keep a terminal open for the watcher trigger (step 8) and screen recording on.

## The run

| #   | Action                                                                                                         | Must be true                                                                                                                                                                                                                                                                                             | Evidence                   |
| --- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1   | Launch the APK on a fresh install                                                                              | Demo wallet renders **$18,535.88 paper / $6,065.16 real** within ~2 s, hero first, connect card below it                                                                                                                                                                                                 | Screenshot `portfolio.png` |
| 2   | Open the worst token (largest gap, TRLLN in the demo)                                                          | Slider, 10/25/50/100 buttons, pool list with depth and "deepest" tag, signals in plain language                                                                                                                                                                                                          | Screenshot `slider.png`    |
| 3   | Tap 100%, then drag to 10% and back                                                                            | Dollars fall as size grows; the "under 2% impact" pill never lies about the size                                                                                                                                                                                                                         | Video clip 0:15–0:35       |
| 4   | On a phone with **no wallet app**, tap **Connect** once                                                        | If the SDK’s own “We can’t find your Seeker” sheet appears, close it; the card underneath now says “No wallet app on this phone” with both stores and _I installed one — check again_                                                                                                                    | Screenshot `nowallet.png`  |
| 5   | Install Phantom (or Fake Wallet), open it once, come back, tap **Connect** and approve                         | A wallet opens and asks to approve the connection; address appears and balances replace the demo without a blank frame or the app closing. Phantom may show a red “identity could not be verified” banner — note it and tap **Connect**. With an empty wallet, tap **Explore the demo with this wallet** | Video clip 1:15–1:45       |
| 6   | Open a token (live, or a demo token reached from step 5) → pick a **25%** target → **Arm exit plan** → approve | Wallet sheet appears, signature returns; screen says signed, not broadcast; no explorer link unless the wallet fell back to sign-and-send. A demo token signs a fee-free memo message and arms no watcher; a live token arms a server rule and the server does not store or return the memo signature    | Video clip                 |
| 7   | Kill the app and reopen with the wallet still connected                                                        | Last real numbers appear immediately with “Showing your last update · refreshing…”, then update in place                                                                                                                                                                                                 | Screenshot                 |
| 8   | Arm a live plan already met, wait for the 5-minute cron                                                        | Token screen polls `/v1/watches` and shows `Triggered at HH:MM` without a manual refresh; push registration returns 403 on the v1.0.14 Worker (`push:false`)                                                                                                                                             | Video clip 1:45–2:15       |
| 9   | Turn on airplane mode, reopen the app                                                                          | Last real numbers marked “Offline copy · updated …” with Retry; **never** the demo wallet over a connected wallet, never a blank screen                                                                                                                                                                  | Screenshot                 |
| 10  | Open **About**                                                                                                 | Method, limitations, CoinGecko attribution, version                                                                                                                                                                                                                                                      | Screenshot `signals.png`   |
| 11  | Rotate, background/foreground, open from a notification deep link                                              | No crash, no lost scroll, no stuck spinner                                                                                                                                                                                                                                                               | Manual note                |

Notes from the 2026-12-14 runs on the Nokia 2.3:

- With **two** wallet apps installed, Android shows an **Open with** chooser over the SDK sheet. Pick the wallet and tap **Always** so later attempts skip the chooser.
- Phantom takes ~40 s to cold start on this phone (splash, then its dashboard). Wait for it before judging the connect.
- Fake Wallet shows **"Session active, awaiting requests from dApp…"** while the association is open. The connect is only proven when the wallet returns and Realize shows the wallet's address instead of the demo card.
- Phantom's approval sheet carries a red **"This app's identity could not be verified. It may be impersonating another app."** banner for any dApp whose domain does not publish Digital Asset Links. v1.0.9 points `identity.uri` at the Worker origin, which serves `/.well-known/assetlinks.json` with the release certificate so wallets can verify the app; if the banner remains, record it as a known direct-install caveat rather than hiding it.
- If the wallet opens but Realize never receives an address, first check the battery and that the wallet was not swiped away; then capture `adb logcat` if the phone is on USB.

Watcher trigger from the terminal (replace wallet, mint, amount):

```bash
curl -s -X POST https://realize-proxy.topmemberdidit.workers.dev/v1/watch \
  -H 'content-type: application/json' \
  -d '{"wallet":"<connected wallet>","mint":"<mint>","symbol":"TRLLN","targetRealUsd":0.01,"amount":<amount>}'
```

The hardened API returns only the rule id, wallet, mint, symbol, targets and timestamps — never `amount` or a memo
signature. The endpoint is address-keyed, not wallet-signature authenticated in v1.0.14, so do not test it by writing
rules for an address you do not control.

## What counts as a failure (stop and fix before recording)

- Any frame where a connected wallet shows the demo wallet's numbers.
- A spinner longer than 10 s after the first launch (the demo path should never
  hit the network).
- The slider jumping, sticking, or leaving the thumb off the track.
- Arm asking for a _transaction send_ rather than a signature, or moving funds.
- `$0.00` on a position that has value (sub-cent formatting regressed).
- The error boundary appearing during normal navigation.
- Any screen with a CoinGecko number and no attribution.

## After the run

- Put captures in `docs/screenshots/` as `portfolio.png`, `slider.png`,
  `signals.png`, `armed.png` (device resolution, no mockups).
- Paste the video link into `README.md` under **Demo video** and into the
  hackathon submission.
- Update `docs/SUBMISSION.md`: tick connect/sign, video and screenshots, then
  replace the "not yet verified" paragraph with what the device run proved.
- Record the phone model, Android version, wallet app and APK SHA in the
  submission notes. A judge reproducing the run should land on the same result.
