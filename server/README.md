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

`npm run dev` runs the exact artifact the edge entry produces, under Node, with an in-memory KV. No Deno install, no Cloudflare account and no `wrangler` are needed. The watcher that production runs on a 5-minute cron runs every 30 seconds here (`WATCH_INTERVAL_SECONDS=5` to hurry it), so an armed plan can fire while you are looking at it. `npm run dev:cf` is the `wrangler dev` path if it works on your network.

## Deploy

Judges' phones need a public HTTPS URL, so deploy the proxy. The app never holds the key; it only knows this URL.

### Cloudflare Workers (recommended)

Free, open to new accounts, and it supplies the KV store and the 5-minute cron the watcher needs. Nothing has to run on your machine: `.github/workflows/deploy-api.yml` creates the namespace, deploys, and fails unless the live URL prices a real token.

1. Create a free account at https://dash.cloudflare.com/sign-up.
2. My Profile → **API Tokens** → **Create Token** → **Edit Cloudflare Workers**.
3. Add the repository secret (Settings → Secrets and variables → Actions):
   - `CLOUDFLARE_API_TOKEN` — the token from step 2
   - `CLOUDFLARE_ACCOUNT_ID` — optional: resolved from the token when omitted
4. Set the two API keys **once, in Cloudflare, not in GitHub** (Worker → Settings → Variables and Secrets → Add → Secret):
   - `CG_KEY` — the CoinGecko Analyst key
   - `SOLANA_RPC_URL` — a Helius/QuickNode endpoint with its key in the URL. The public RPC rejects data-centre IPs, so without it every wallet reads as empty.

   A deploy never touches existing secrets, so they survive every run of the workflow; keeping them out of CI means no workflow on this repo can read them out.

5. Actions → **Deploy API** → **Run workflow**. It prints `LIVE: https://realize-proxy.<subdomain>.workers.dev`, and fails if `/health` reports a missing key or `rpc: public-default`, which is how you know step 4 was skipped.

If the first run stops with "workers.dev subdomain", open Workers & Pages once in the dashboard, choose a subdomain, and re-run.

By hand instead:

```bash
npx wrangler login
npx wrangler kv namespace create realize-watch   # paste the id into wrangler.toml
npx wrangler secret put CG_KEY
npx wrangler secret put SOLANA_RPC_URL
npx wrangler deploy
```

### Deno Deploy (no longer an option)

Deno Deploy closed to new projects in 2026 and shuts down in April 2027. `server/edge/main.ts` is still a working Deno entry, and it is what local development runs, but do not deploy there.

To check the edge artifact before deploying, without Deno or Wrangler: `npm run smoke:edge` runs the bundled module under a small shim and makes real requests to `/health`, `/v1/token/:mint`, `/v1/watch` and `/v1/watches`.

Either way, then set `EXPO_PUBLIC_REALIZE_API` to the printed URL in the app's `.env` (or the `REALIZE_API_URL` Actions variable) and rebuild.

## Routes

| Route                       | Purpose                                        |
| --------------------------- | ---------------------------------------------- |
| `GET /health`               | Key + KV presence, for a 5-second sanity check |
| `GET /v1/portfolio?wallet=` | Balances + CoinGecko snapshots, cached 45s     |
| `GET /v1/token/:mint`       | One token, for the share path and the watcher  |
| `POST /v1/watch`            | Arm a plan, optionally with the signed memo    |
| `GET /v1/watches?wallet=`   | Armed plans for a wallet                       |
| `POST /v1/push/register`    | Store an Expo push token for a wallet          |

## Notes

- CoinGecko reserves come back as `reserve_in_usd`; the model assumes a 50/50 value split to derive base reserves. See `src/cg.ts`.
- Every parser is tolerant. A missing field becomes `undefined`, never a thrown error inside a cron run.
- Set `PUSH_SECRET` to require an `x-realize-secret` header on push registration.
