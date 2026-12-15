# Demo script (3 minutes)

> **The cut that exists is a 2:25.2 master (YouTube displays 2:26), and its shot-for-shot script — with the narration line for
> every scene, the motion and the twenty-three sound cues — is `docs/DEMO-SCRIPT.md`.** This file is the
> longer three-minute plan kept for reference; parts of it (the watcher shot, the Jupiter shot) are not
> on the current recording.

The video is won in the first 15 seconds and again at the slider. Everything else is proof.

## Before you record

1. Install the **release APK** (it already points at the live proxy). No local server needed for the portfolio, the slider or the signals.
2. A Seeker (or any Android phone) with a wallet that supports MWA — **Fake Wallet** is fine. It needs no SOL: arming signs a memo and broadcasts nothing.
3. Airplane-mode check: turn Wi-Fi off, reload, and confirm a previously loaded wallet shows its last real numbers marked as an offline copy (a wallet that never loaded shows labelled demo data instead). Never a blank screen.
4. For the watcher shot, arm a plan whose target is already met, so the next cron tick fires it (see 1:45 below).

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
Connect with Seeker Connect / Fake Wallet. Go back to the token, pick the **25%** target (about $2,050 on this position), tap **Arm exit plan**, approve in the wallet, show the returned signature. Then go back to the portfolio: the **Exit plans** card shows TRLLN, its target and "Watching".

> "Arming signs the plan with your wallet - a memo, no funds move, nothing broadcast - and then the phone stops being the thing that watches the market."

**1:45–2:15 — the watcher.**
Android push needs Firebase credentials in the build, so on this APK the trigger shows on the token screen instead. Arm a plan that is already met, then cut to the phone showing `Triggered at HH:MM`. To arm one from a terminal:

```bash
curl -s -X POST https://realize-proxy.topmemberdidit.workers.dev/v1/watch \
  -H 'content-type: application/json' \
  -d '{"wallet":"<the wallet you connected>","mint":"<mint>","symbol":"TRLLN","targetRealUsd":0.01,"amount":<amount>}'
```

The deployed cron runs every five minutes; the card polls every twenty seconds, so the line appears on its own. Cut the wait and caption it.

> "The plan lives on the proxy, not on the phone. It re-prices the position every five minutes and tells me the moment the exit is worth taking. With Firebase configured the same event arrives as a notification."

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

| They will do this                    | It must not break                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Install the APK with an empty wallet | Demo mode renders the full product                                                               |
| Connect the Fake Wallet and sign     | Wallet sheet appears, signature returned, plan armed                                             |
| Turn off Wi-Fi                       | Last real numbers marked as an offline copy, or labelled demo data; no crash, no spinner forever |
| Open the worst token                 | Slider is smooth at 1% steps                                                                     |
| Tap "About"                          | Method, limitations and attribution are there                                                    |
