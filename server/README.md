# Realize proxy

Small edge service in front of CoinGecko. Two jobs:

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

`npm run dev` runs the exact bundle Deno Deploy serves, under Node, with an in-memory KV. No Deno install, no Cloudflare account and no `wrangler` are needed. The watcher that Deno runs on a 5-minute cron runs every 30 seconds here (`WATCH_INTERVAL_SECONDS=5` to hurry it), so an armed plan can fire while you are looking at it. `npm run dev:cf` is the Cloudflare path if you have it working.

## Deploy

Judges' phones need a public HTTPS URL, so deploy the proxy. The app never holds the key; it only knows this URL.

### Deno Deploy (recommended)

Operated from CI: `.github/workflows/deploy-api.yml` bundles `deno/main.ts` into one module and deploys it.

1. Create a free project at https://dash.deno.com.
2. Create an access token and add it as the repository secret `DENO_DEPLOY_TOKEN`.
3. Add the repository variable `DENO_PROJECT` with the project slug.
4. In the Deno project's settings, add the variables from `.dev.vars` (`CG_KEY` first).
5. Actions → **Deploy API** → Run workflow. It prints the `https://<project>.deno.dev` URL.

Deno Deploy supplies the KV store (`Deno.openKv`) and the 5-minute cron (`Deno.cron`), so nothing else is needed.

To check the artifact before deploying, without Deno installed: `npm run smoke:deno` runs the bundled module under a small Deno shim and makes real requests to `/health`, `/v1/token/:mint`, `/v1/watch` and `/v1/watches`.

### Cloudflare Workers (alternative)

```bash
npx wrangler login                       # opens the browser once
npx wrangler kv namespace create WATCH   # paste the printed id into wrangler.toml
npx wrangler secret put CG_KEY           # the Analyst key, stored by Cloudflare
npx wrangler deploy                      # prints https://realize-proxy.<subdomain>.workers.dev
```

Either way, then set `EXPO_PUBLIC_REALIZE_API` to the printed URL in the app's `.env` (or the `REALIZE_API_URL` Actions variable) and rebuild.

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
