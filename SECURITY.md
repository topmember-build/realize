# Security policy

Realize is a wallet-adjacent app: it reads public chain data, asks a wallet to sign a memo, and never
holds a key. That makes the interesting attack surface small but not empty, and this file says how to
report what you find.

## Supported versions

The latest release on the [releases page](https://github.com/topmember-build/realize/releases/latest) is
the only supported version. Fixes ship as a new tag; there are no backports.

## Reporting a vulnerability

Report privately through GitHub: **Security → Advisories → Report a vulnerability** on this repository.
That opens a draft advisory only you and the maintainer can see.

Please do not open a public issue, and do not include a working exploit in a pull request.

Include what you have:

- the version, the device or the URL you tested (the proxy at
  `https://realize-proxy.topmemberdidit.workers.dev` is in scope);
- what an attacker gains — a signature the user did not intend, a key read out of an artifact, a number
  that misrepresents the exit;
- reproduction steps, and a screenshot or request/response if it is a server issue.

Expect an acknowledgement within 72 hours and an assessment within a week. This is a hackathon project
maintained by one person, so there is no bounty — only credit in the advisory, if you want it.

## In scope

| Area        | Examples of what counts                                                                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Signing** | Getting the app to sign something the screen did not describe; a memo that a wallet could be tricked into treating as a transaction; a path that calls `sendTransaction` where the UI says "nothing is broadcast".                         |
| **Secrets** | A CoinGecko key, RPC credential or signing key found in the APK, the JS bundle, the dex, a build log, a workflow file or a committed env file.                                                                                             |
| **Proxy**   | Injecting a price, pool or balance into a response; cache poisoning across wallets; corrupting another wallet's rules beyond the documented address-keyed watch API limit; a route that returns a secret, memo signature or position size. |
| **Model**   | A position priced above what could be sold, a honeypot counted as money, an overflow or precision loss that inflates proceeds, or a claim in the UI the maths does not support.                                                            |
| **Client**  | Injection from remote text into the UI, a stored snapshot shown as live, a demo-number leak into a connected wallet's screen.                                                                                                              |

## Out of scope

- Missing hardening headers, rate limits or spam protection with no demonstrated impact.
- The 50/50 pool assumption, the top-14 position cap or estimate-versus-quote — these are documented
  limits in the [README](README.md#limitations), not vulnerabilities.
- The known v1.0.14 watch-API limitations: `/v1/watch` and `/v1/watches` are address-keyed rather than
  wallet-signature authenticated, and push registration is intentionally closed on the public Worker.
  Responses omit the memo signature and position size; true wallet-proof auth needs a new APK.
- Reports against a non-release build, or a fork you modified.
- Social engineering, physical access to an unlocked device, or a rooted device with a malicious wallet app.
- Automated scanner output with no demonstrated consequence.

## How the secrets are kept

For anyone auditing rather than reporting: `CG_KEY` and `SOLANA_RPC_URL` exist only as Cloudflare Worker
secrets, set in the dashboard. They are not repository secrets and not workflow inputs, so no workflow can
read them. The Android build scans the finished artifact for the live key and fails on a hit. See
[Security model](README.md#security-model).
