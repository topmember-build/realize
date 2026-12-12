# Realize proxy

Small Cloudflare Worker in front of CoinGecko. Two jobs:

1. **Keep the key out of the APK.** The app never sees `CG_KEY`.
2. **Watch armed exit plans** on a 5-minute cron and send an Expo push when the real exit value crosses the target.

## Setup

```bash
npm install
cp .dev.vars.example .dev.vars     # add your CoinGecko key
npm run probe                      # confirms which endpoints your plan reaches
npm run check:live                 # prices one real token end to end (no wrangler needed)
npm run dev                        # http://localhost:8787
```

`wrangler dev` simulates KV locally, so no Cloudflare account is needed to build the demo.

## Deploy

```bash
npx wrangler kv namespace create WATCH   # put the id in wrangler.toml
npx wrangler secret put CG_KEY
npx wrangler deploy
```

Then set `EXPO_PUBLIC_REALIZE_API=https://<worker>.workers.dev` in the app's `.env` and rebuild.

## Routes

| Route | Purpose |
|---|---|
| `GET /health` | Key + KV presence, for a 5-second sanity check |
| `GET /v1/portfolio?wallet=` | Balances + CoinGecko snapshots, cached 45s |
| `GET /v1/token/:mint` | One token, for the share path and the watcher |
| `POST /v1/watch` | Arm a plan, optionally with the signed memo |
| `GET /v1/watches?wallet=` | Armed plans for a wallet |
| `POST /v1/push/register` | Store an Expo push token for a wallet |

## Notes

- CoinGecko reserves come back as `reserve_in_usd`; the model assumes a 50/50 value split to derive base reserves. See `src/cg.ts`.
- Every parser is tolerant. A missing field becomes `undefined`, never a thrown error inside a cron run.
- Set `PUSH_SECRET` to require an `x-realize-secret` header on push registration.
