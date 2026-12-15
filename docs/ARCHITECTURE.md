# Architecture

## The shape

```
┌──────────────────────────────┐
│  Realize (Android, Expo RN)  │
│  Seeker Connect / MWA        │
│  model.ts runs on device     │
└──────────────┬───────────────┘
               │ HTTPS, no keys
┌──────────────▼───────────────┐
│  Edge proxy (server/)        │
│  • /v1/portfolio             │
│  • /v1/token/:mint           │
│  • /v1/watch                 │
│  • cron */5 → exit watcher   │
│  CG_KEY, KV cache, push      │
└────────┬─────────────┬───────┘
         │             │
   CoinGecko API   Solana RPC + Expo Push
```

Two rules drive every decision:

1. **No key in the APK.** The app never calls CoinGecko.
2. **One model.** `lib/realize/model.ts` is pure TypeScript. The app renders it instantly (so the slider has no latency), the worker uses it for the watcher, and the tests pin it.

## Request flow

**Portfolio**

1. `GET /v1/portfolio?wallet=…`
2. KV lookup `pf:<wallet>` (45s) → hit returns immediately.
3. `getTokenAccountsByOwner` against SPL Token and Token-2022.
4. Batched CoinGecko prices (`/tokens/multi`, 30 per call).
5. Keep the top 14 by paper value. Dust never triggers a pool lookup.
6. Per token: pools (cached `tok:<mint>`, 120s), holder concentration, mint facts in one `getMultipleAccounts`.
7. Return `{ wallet, asOf, balances, tokens }`. **The app computes the model.**

Returning raw snapshots rather than finished numbers is deliberate: it keeps the server dumb, lets the slider stay 60fps, and means a model fix ships in the app without a worker deploy.

**Arm an exit plan**

1. App builds a memo instruction: `realize:exit:v1:<mint>:<symbol>:target=<usd>:at=<ts>`.
2. Signs and sends through Seeker Connect. No funds move.
3. `POST /v1/watch` with the signature, wallet, mint and position size.
4. Cron re-prices every 5 minutes; a rule fires at most once per 6 hours.
5. Expo push `{ title, body, data: { url: 'realize://token/<mint>' } }`.

## Failure behaviour

| Failure                 | What the user sees                                             |
| ----------------------- | -------------------------------------------------------------- |
| Proxy unreachable       | Labelled demo wallet + the reason. Never a blank screen.       |
| CoinGecko 429 / 5xx     | Per-token degrade: pools `[]` → "no indexed exit".             |
| RPC unavailable         | Balances fail; proxy returns an error; app falls back to demo. |
| Jupiter unavailable     | The second-opinion card simply stays closed.                   |
| No push credentials     | Alerts save locally; the UI says so.                           |
| Pool math > paper value | Capped at paper value.                                         |

## Costs and limits

- 1 KV read/write per portfolio, 1 per token (120s TTL).
- Cold portfolio: 1 + ⌈mints/30⌉ price calls + 14 pool calls + 14 info calls, chunked 5 at a time.
- Cron cost scales with armed rules, not users.
- On the free Worker tier, KV writes are the bottleneck; the 45s portfolio cache is the lever.

## Why not a swap in v1

The product's decision is _"is this worth leaving for?"_, not _"execute it"_. Arming signs a real transaction through the wallet, which is what the judges test, without putting a half-tested swap route in front of a live pool. A Jupiter route is already fetched for the second opinion; wiring it to `executeExit` is the next commit, not a rewrite.

## Roadmap, in order

1. Jupiter execution from the armed plan (the quote is already there).
2. Home-screen widget: paper vs real, one number each.
3. Share-sheet intent: send a contract address from Telegram/X into Realize.
4. Time-sliced exits (sell 10% an hour) instead of one full sale.
5. Seeker Genesis Token: real-time (30s) alerts for holders, daily for everyone else.
