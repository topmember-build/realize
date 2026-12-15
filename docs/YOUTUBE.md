# YouTube: applying the metadata and captions

The published video is https://youtube.com/shorts/QE2_kVcf11U (video id `QE2_kVcf11U`). Nothing here changes the cut;
the master stays `realize-demo-v1.0.14-r4.mp4` (2:25.2; YouTube displays 2:26).

## Steps in YouTube Studio

1. Open [YouTube Studio → the video's details](https://studio.youtube.com/video/QE2_kVcf11U/edit) while signed in as the
   channel owner.
2. **Title:** keep `Realize — what your bags are actually worth (Solana Mobile + CoinGecko)`.
3. **Description:** replace the current description with the copy in [Description](#description) below. It includes ten
   chapters; the first starts at `0:00` and every chapter is at least 13 seconds long, so YouTube can show them.
4. **Save** (top right).
5. **Subtitles:** left sidebar → **Subtitles** → the video's language (English) → **Add** → **Upload file** →
   **With timing** → choose [`docs/DEMO-CAPTIONS.srt`](DEMO-CAPTIONS.srt) (or `docs/DEMO-CAPTIONS.vtt`). Publish it and
   spot-check at `0:10`, `1:10` and `2:20`. The cues follow the authored narration in `scripts/demo/vo.mjs`, so they
   spell out “eighteen thousand five hundred” and fix the auto-caption's `$18,500` / `$6,65`.
6. **Pinned comment:** open the video's watch page, post the comment in [Pinned comment](#pinned-comment) below, then
   pin it. If a comment from the upload already says the old blanket “broadcasts nothing, costs no SOL” wording, edit
   or replace it with this one.
7. **Check while signed out / in a private window:** description, chapters, duration `2:26`, captions and pinned
   comment. Do not re-upload or re-cut the video.

## Description

```text
Realize — what your bags are actually worth.

Your wallet shows paper value: what your tokens would be worth if you could sell them at the last traded price. For long-tail Solana tokens that number is mostly fiction. Thin pools cannot absorb a full exit, so the price you see is not the price you would get.

Realize prices the exit instead: a full sell walked through the pools CoinGecko indexes on Solana, deepest first, fee-adjusted, capped at 99.9% of the deepest pool reserve. The result is an estimate of what your position would actually realise today — not a quote or a guarantee.

This demo is the 2:25.2 master (YouTube displays 2:26), recorded on a Nokia 2.3 (Android 11, 32-bit) from the v1.0.14 APK. Narrated by the author.

Chapters
0:00 The gap: $18,535.88 on paper, $6,065.16 if sold
0:13 A price is not an exit
0:27 Selling the whole position, pool by pool
0:42 One position, worked out
0:57 What this is not — and where it runs
1:16 The key never ships; connecting Phantom
1:30 Demo takeover, empty wallet, signed memo
1:43 The armed plan, re-priced
1:56 Armed means watched — and install from Releases
2:14 Realize: what your bags are actually worth

What you'll see
• The two numbers side by side: $18,535.88 on paper, $6,065.16 if sold today (-67%).
• A position worked out pool by pool: $1,850.00 in, $1,845.34 out, 0.3% impact across three pools.
• A real empty wallet: "Nothing we can price in this wallet" instead of an invented number.
• A labelled demo wallet, so every screen in the video is reachable in the APK.
• Phantom signing a memo that names the exit target. For demo positions Realize uses a fee-free message signature and broadcasts nothing; the video shows that path.
• The armed plan on the token screen. Live plans are re-priced every five minutes by a Cloudflare Worker cron — a heads-up, not a trade.

How it works
• Model: constant-product sell against CoinGecko-indexed Solana pools, deepest first, each pool's fee included, capped at 99.9% of the deepest reserve and at paper value. Honeypots are priced at $0.
• Wallets: Seeker Connect / Mobile Wallet Adapter compatible wallets (Phantom, Solflare, Seeker). The app receives a session, never a seed phrase.
• Arming: demo positions sign a fee-free memo message; live positions sign a memo transaction without broadcasting, with a sign-and-send fallback for wallets that lack sign-only support (network fee only, no token transfer).
• Keys: CoinGecko and RPC credentials live in the Cloudflare Worker, never in the APK. CI scans the release bundle for credentials before signing.
• Proxy hardening (2026-12-15, no APK rebuild): the watcher uses the same realizePosition model as the app; watch responses strip the memo signature and position size; push registration is disabled (403) until a wallet-authenticated APK; generic upstream errors, no-store, input validation and best-effort rate limits.

Links
• Source code (MIT): https://github.com/topmember-build/realize
• Download the APK (v1.0.14, Android 7+, 32-bit and 64-bit): https://github.com/topmember-build/realize/releases/tag/v1.0.14
• Live proxy health: https://realize-proxy.topmemberdidit.workers.dev/health
• Method, limits and setup: https://github.com/topmember-build/realize#readme

Honest limits
• These are estimates from pool reserves, not quotes. No router promised a fill.
• The exit-plan flow in the video signs a demo-position memo; it arms no watcher. A live funded watcher trigger has not been fired on hardware yet.
• Signing a memo proves wallet intent; it does not move funds.
• The watch API is address-keyed, not wallet-signature authenticated in v1.0.14, and push registration is disabled on the public Worker. The token screen polls for triggered state.
• Market data by CoinGecko, attributed on every screen. Demo figures are illustrative.
• Estimates only, not financial advice. Liquidity moves faster than prices.

Built for the Long Tail: Seeker Mobile Apps with CoinGecko Data hackathon. Tested on a Nokia 2.3 (Android 11, 32-bit), built with Expo SDK 58 / React Native, Hono on Cloudflare Workers, and GitHub Actions.

Realize is an independent project, not affiliated with or endorsed by CoinGecko or Solana Mobile.

#Solana #CoinGecko #SolanaMobile #Seeker #Android #DeFi
```

## Pinned comment

```text
Links from the video:
• Repo (MIT): https://github.com/topmember-build/realize
• APK v1.0.14 (Android 7+, 32-bit/64-bit): https://github.com/topmember-build/realize/releases/tag/v1.0.14
• Method, setup and limits: https://github.com/topmember-build/realize#readme

Scope note: this is a 2:25 cut (YouTube shows 2:26). The wallet signature shown is Phantom signing a memo for a demo position on an empty wallet — signed, never broadcast, no SOL spent. Live positions sign a memo transaction without broadcasting where the wallet supports sign-only. All numbers are estimates from CoinGecko-indexed pool reserves, not quotes or guarantees. The watcher cron and API are live; a funded on-device watcher trigger and push delivery remain untested in v1.0.14 (push registration is disabled on the public Worker). Market data by CoinGecko.
```

## Why the old copy was changed

- The original release note said arming “signs a memo and broadcasts nothing, so it costs no SOL” for every wallet.
  That is true for demo positions (`signMessages`) and for live positions on sign-only wallets (`signTransaction`), but
  not for wallets that only support sign-and-send: that fallback broadcasts a memo-only transaction and pays a network
  fee (no token transfer). The description and pinned comment now say which path is which.
- The old chapters used different scene boundaries; the new chapters start on the cut's scene boundaries, and
  the old auto-captions misheard the dollar amounts. The new caption file is authored text timed to the uploaded
  video.
- `docs/DEMO-CAPTIONS.srt` and `.vtt` are generated from the script; if the video is ever re-cut, re-time them against
  the new master instead of uploading stale timings.
