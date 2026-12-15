# Contributing

This is a one-person hackathon project, but the bar is the same as a maintained one: a change is either
green on every gate or it does not land. This file says what those gates are.

## Before you change anything

```bash
npm install
cd server && npm install && cd ..
cp .env.example .env            # EXPO_PUBLIC_REALIZE_API
cd server && cp .dev.vars.example .dev.vars   # your own CoinGecko key
```

A CoinGecko key is required for anything that touches live data. `npm run probe` in `server/` tells you
which endpoints your plan can reach. The setup walkthrough, including the AWS-free Android SDK bootstrap,
is in the [README](README.md#run-it).

## The gates

```bash
npm run ci                    # tsc --noEmit → eslint → prettier --check → vitest → expo prebuild
cd server && npm run typecheck   # the proxy is compiled separately; its tests live in server/src/*.test.ts
                                  # and run from the root suite, not from server/
```

- **Typecheck and tests are not optional.** `116` tests cover the model, both screens, the arming flow
  and the proxy routes. A change that alters the model's arithmetic needs a test that would fail without it.
- **Formatting is enforced.** `npx prettier --write .` before you commit; `LICENSE` and
  `server/.wrangler-dry/` are ignored because they have no parser.
- **The APK gate only runs in CI.** Pushing a `v*` tag typechecks, tests, prebuilds, signs, then checks
  the ABIs, scans the bundle for the live CoinGecko key and asserts the signer certificate. Do not tag to
  "see if it works" — use the **Verify APK** workflow on a branch.

## Rules that are not negotiable

- **No credential, ever.** `CG_KEY` and `SOLANA_RPC_URL` live in the Cloudflare dashboard, not in the
  repo, not in `.dev.vars` in a commit, not in a workflow input. If you see one in a diff, it is a
  security issue — report it as described in [`SECURITY.md`](SECURITY.md) instead of opening an issue.
- **No media in git.** Recordings, renders, audio and everything under `docs/media/` stay local; the
  pipeline that produces them is versioned in `scripts/demo/`.
- **No claim the app cannot back up.** If a screen says "signed", something was signed and nothing was
  broadcast. If it says "estimate", nothing is a quote. Numbers in the README come from a run, and the
  run is written down in [`docs/SUBMISSION.md`](docs/SUBMISSION.md).
- **Do not touch the demo wallet's numbers** without re-recording the screenshots in `docs/screenshots/`;
  they are captures of the release build.

## Pull requests

One concern per pull request, and say which gate proves it. Describe the failure you saw before the fix,
not just the fix — the useful part of a diff is the bug it removes.

Dependency bumps are welcome when they keep the Android build green on `armeabi-v7a`. React Native,
Expo and the Solana Mobile packages are pinned deliberately: this app has to install and run on a Nokia
2.3, and a casual bump is how that breaks.
