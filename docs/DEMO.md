# Demo script (3 minutes)

The video is won in the first 15 seconds and again at the slider. Everything else is proof.

## Before you record

1. Emulator or Seeker with the **Fake Wallet** installed. It needs no SOL: arming signs a memo and broadcasts nothing.
2. `cd server && npm run dev`, with `CG_KEY` in `.dev.vars`.
3. `cd realize && npm run android` and leave the app on the portfolio screen in **demo mode**.
4. Airplane-mode check: kill the proxy once and confirm the app degrades to the labelled demo instead of a blank screen. Then restart it.

## Shot list

**0:00–0:15 — the claim.**
Open on the demo portfolio. Say nothing about the app name yet.

> "This wallet says eighteen thousand dollars. If I sold everything right now, I would get six thousand. Not because the price is wrong — because the money isn't there."

Let the two numbers sit on screen.

**0:15–0:35 — the slider.**
Tap the worst row (TRLLN). Drag the slider from 100% down to 10% and back up.

> "This is the same position at different sizes. Drag it and the dollars disappear. No wallet shows you this, because a wallet only knows the last price."

**0:35–0:55 — why.**
Scroll the signals.

> "You're bigger than the pool. Top ten wallets hold 88%. The mint authority is live, so they can dilute you at any moment. And this one has no pool at all — it is worth exactly nothing, today."

**0:55–1:15 — second opinion.**
Tap "Ask Jupiter for a quote".

> "That's our estimate. Here's a live venue pricing the same sell. If the two disagree, we show you the disagreement."

**1:15–1:45 — connect and sign.**
Connect with Seeker Connect / Fake Wallet. Go back to the token, tap **Arm exit plan**, approve in the wallet, show the returned signature.

> "Arming signs the plan with your wallet - a memo, no funds move, nothing broadcast - and then the phone stops being the thing that watches the market."

**1:45–2:15 — the push.**
Fire the watcher. In the demo that is `npm run dev` in `server/`, which runs the same watcher callback as the deployed Worker every 30 seconds (`WATCH_INTERVAL_SECONDS`), then a `POST /v1/watch` with a target the position already meets. Notification lands:

> "TRLLN exit opened — you can now exit for $412."

Tap it. It deep-links straight to the token screen.

**2:15–2:40 — the honest backend.**
Show `server/src/index.ts` for five seconds.

> "The CoinGecko key is not in the APK. Everything goes through this small worker, which also caches and runs the watcher. If the proxy is down, the app says so and falls back to labelled demo data."

**2:40–3:00 — the point.**
Back on the portfolio.

> "Realize doesn't tell you what your tokens are worth. It tells you what you can leave with. For the long tail, that's the only number that matters."

## Lines to avoid

- "AI-powered", "revolutionary", "we use blockchain".
- Any claim of being a quote. Say "estimate" and show the disclaimer.
- Any invented percentage. If you cannot show it on screen, cut it.

## What judges will try

| They will do this | It must not break |
|---|---|
| Install the APK with an empty wallet | Demo mode renders the full product |
| Connect the Fake Wallet and sign | Wallet sheet appears, signature returned, plan armed |
| Turn off Wi-Fi | Labelled fallback, no crash, no spinner forever |
| Open the worst token | Slider is smooth at 1% steps |
| Tap "About" | Method, limitations and attribution are there |
