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
│  • /v1/watches               │
│  • cron */5 → exit watcher   │
│  CG_KEY, KV cache + rules    │
└────────┬─────────────┬───────┘
         │             │
   CoinGecko API   Solana RPC + optional Expo Push
```

Two rules drive every decision:

1. **No key in the APK.** The app never calls CoinGecko.
2. **One model.** `lib/realize/model.ts` is pure TypeScript. The app renders it instantly (so the slider has no latency), the worker uses it for the watcher, and the tests pin it.

## Request flow

**Portfolio**

1. `GET /v1/portfolio?wallet=…`
2. KV lookup `pf:<wallet>` (90 s fresh) → hit returns immediately. A 24 h `pf:stale:<wallet>` copy is served stale-while-revalidate if a refresh fails or is slow.
3. `getTokenAccountsByOwner` against SPL Token and Token-2022.
4. Batched CoinGecko prices (`/tokens/multi`, 30 per call).
5. Keep the top 14 by paper value. Dust never triggers a pool lookup.
6. Per token: pools (top six deepest), volume/buy/sell activity and deepest-pool age, plus risk info, cached under `tok:v2:<mint>` (600 s). Risk has its own 10-minute-fresh cache with a 24 h last-known-good fallback; a cold-cache risk failure makes the token unavailable instead of assuming it is safe.
7. Return `{ wallet, asOf, balances, tokens }`. **The app computes the model.**

Returning raw snapshots rather than finished numbers is deliberate: it keeps the server dumb, lets the slider stay 60 fps, and means a model fix ships in the app without a worker deploy.

**Arm an exit plan**

1. App builds a memo instruction: `realize:exit:v1:<mint>:<symbol>:target=<usd>:at=<ts>`.
2. Demo positions sign it as a fee-free message with `signMessages`; live positions ask the wallet to sign a memo transaction without broadcasting, falling back to sign-and-send only when the wallet lacks sign-only support. No tokens move.
3. `POST /v1/watch` with wallet, mint, target and position size. The v1.0.14 client also sends the memo signature; the hardened Worker discards it and never returns it or the position size. Rules live in per-rule KV keys (`rule:<id>`), with legacy `watches:v1` entries migrated on read.
4. Cron re-prices every rule serving a due plan every 5 minutes using the shared `realizePosition` model; a rule fires at most once per 6 hours and is stamped with `lastFiredAt`.
5. The token screen polls `GET /v1/watches?wallet=…` every 20 s and shows `Triggered at HH:MM` from `lastFiredAt`. Expo push is opt-in only when both `PUSH_ENABLED=true` and `PUSH_SECRET` are configured; the public v1.0.14 Worker leaves registration closed (403).

## Failure behaviour

| Failure                 | What the user sees                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| Proxy unreachable       | Labelled demo wallet + the reason. Never a blank screen.                                 |
| CoinGecko 429 / 5xx     | Per-token degrade: pools `[]` → "no indexed exit"; risk fails closed                     |
| RPC unavailable         | Balances fail; proxy returns a generic 502; app keeps last snapshot or offers demo/retry |
| Jupiter unavailable     | The second-opinion card simply stays closed.                                             |
| No push credentials     | Cron still stamps `lastFiredAt`; the app polls it and shows Triggered.                   |
| Pool math > paper value | Capped at paper value.                                                                   |
| Unknown upstream error  | Generic 502 to the client; details only in Worker logs.                                  |

## Costs and limits

- Per-rule KV keys avoid full-list rewrites; portfolio cache is 90 s fresh plus a 24 h stale copy; token cache is 600 s; risk cache is 10 min fresh with a 24 h fallback.
- Cold portfolio: 1 + ⌈mints/30⌉ price calls + up to 14 pool calls + up to 14 info calls, chunked.
- Cron cost scales with armed rules, not users.
- Rate limits are best-effort per isolate, with no per-request KV write; CORS allows only configured browser origins and `/v1/*` is `no-store`.
- On the free Worker tier, KV writes are the bottleneck; rule storage and cache TTLs are the levers.

## Known v1.0.14 limits fixed server-side where possible

- The public watch API is address-keyed, not wallet-signature authenticated. The proxy strips the memo signature and position size and validates inputs, but true wallet-proof auth requires a new APK.
- Push registration is disabled because the v1.0.14 APK cannot supply a shared secret or wallet-bound registration proof.
- `sendTransactions` fallback for wallets lacking sign-only support remains in the APK and can send a memo-only transaction (network fee, no token transfer); the UI labels it.

## Why not a swap in v1

The product's decision is _"is this worth leaving for?"_, not _"execute it"_. The app's plan flow proves wallet signing without putting a half-tested swap route in front of a live pool. A Jupiter route is already fetched for the second opinion; wiring it to `executeExit` is the next commit, not a rewrite.

## Roadmap, in order

1. Wallet-signature authentication for `/v1/watch` and `/v1/watches`, then re-enable wallet-bound push registration.
2. Jupiter execution from the armed plan (the quote is already there).
3. Home-screen widget: paper vs real, one number each.
4. Share-sheet intent: send a contract address from Telegram/X into Realize.
5. Time-sliced exits (sell 10% an hour) instead of one full sale.
6. Seeker Genesis Token: real-time (30 s) alerts for holders, daily for everyone else.
