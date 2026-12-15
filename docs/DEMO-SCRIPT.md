# Realize — demo script (shot for shot)

Two masters, same cut:

- **`realize-demo-v1.0.14-silent.mp4`** — 1080×1920, 30 fps, 59.9 s, no audio.
- **`realize-demo-v1.0.14-with-sfx.mp4`** — the same picture with the fifteen interaction sounds attached.

Record the narration over the **with-SFX** file in Clipchamp. Every line below is written to fit its
scene at roughly 150–170 words per minute. If a line runs long, cut words, not picture.

## The story in one breath

A wallet shows a number that isn't money. Realize prices the exit instead — on the phone, from the
pools that would actually absorb the sell. The proof at the end is a real signature from an empty
wallet on a Nokia 2.3, not a mock-up.

## Scenes

| #   | In     | Out    | Picture                                                                                                    | Narration                                                                                                                           |
| --- | ------ | ------ | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 0:00.0 | 0:06.0 | Card: **$18,535.88** on paper → **$6,065.16** if sold, −67%.                                               | "Your wallet says eighteen thousand dollars. Sell it today, you get six thousand and sixty-five."                                   |
| 2   | 0:06.0 | 0:10.0 | The app on the labelled demo wallet: the same two numbers, then the first positions.                       | "Same wallet. Same prices. Two very different numbers."                                                                             |
| 3   | 0:10.0 | 0:17.0 | Card: **A price is not an exit.** Three reasons.                                                           | "A price is not an exit. Your exit is the next trade — thin pools can't absorb a full sell."                                        |
| 4   | 0:17.0 | 0:24.5 | Card: **Sell the whole position. Pool by pool.** Four steps.                                               | "So Realize simulates the whole sell: every CoinGecko pool, deepest first, fees included. One number, with the working underneath." |
| 5   | 0:24.5 | 0:26.2 | Phone: wallet connected, **"Demo portfolio · wallet connected"** — this wallet holds nothing priceable.    | "Connect the wallet you hold."                                                                                                      |
| 6   | 0:26.2 | 0:29.4 | The demo list scrolls: AIRX −100%, TRLLN −98%, MOONPUP −64%, paper beside real.                            | "Nothing priceable? It says so. The demo takes over."                                                                               |
| 7   | 0:29.4 | 0:31.8 | USDC exit detail: $1,850.00 paper → **$1,845.34** real, 0.3% impact, the 100% slider.                      | "Paper, real depth, and the sale."                                                                                                  |
| 8   | 0:31.8 | 0:34.8 | 50% selected, then **Arm exit plan · $925.20**.                                                            | "Arm the target you'd sell at."                                                                                                     |
| 9   | 0:34.8 | 0:38.1 | Phantom's **Sign message** sheet: the memo `realize:exit:v1:…:target=925USD`, Account 1, then **Confirm**. | "Phantom signs a memo — nothing is broadcast."                                                                                      |
| 10  | 0:38.1 | 0:40.9 | **Exit plan armed** with the signature, the target still 50%.                                              | "Signed. Armed. Re-priced every five minutes."                                                                                      |
| 11  | 0:40.9 | 0:46.9 | Card: **An exit you can price from anywhere.** Seeker Connect, one memo signature, the proxy.              | "This belongs on a phone. Seeker Connect hands the app a session, not a seed phrase."                                               |
| 12  | 0:46.9 | 0:52.9 | Card: **The key never ships.** Worker-side keys, CI scanning the bundle, the native template.              | "The keys never ship. They live in a Cloudflare Worker, and CI proves the APK carries neither."                                     |
| 13  | 0:52.9 | 0:59.9 | Closing card: realize, the four chips, repo link, "Opens on a labelled demo wallet".                       | "Realize. What your bags are actually worth. Repo and APK are in the description."                                                  |

Scenes 2 and 5–10 are the real app, recorded on the Nokia 2.3 the APK is tested on. Nothing in the
video is a mock or a re-creation.

## Motion already in the cut

- **Cards are never still.** Each card is a background plate plus six or seven reveal units. The units
  arrive in reading order — kicker, each headline, row, note, footer — each rising 26 px and fading up
  over 0.6 s, staggered 0.42 s apart, so a card is still assembling while the viewer reads it. The whole
  card then rises 44 px across the scene on an ease, and a teal rule runs along the bottom edge at
  constant speed. **Text is never scaled**, so no line shimmers, softens or judders.
- **Footage never jumps.** The phone sits in an 8 px bezel with a rounded screen, a soft shadow and a
  fade into the glass at the bottom, over a blurred backdrop of the same frame. Each scene pans the
  camera up 44 px — a moving crop window, so the screen is never resampled and UI text stays as sharp as
  the frame it was captured on.
- **Captions arrive with the picture.** The chapter label fades up first; the line then rises 20 px into
  place. Both sit on a 180 px band pinned to the bottom, so nothing is ever clipped by it.
- **Fifteen cues were synthesised for this cut** — no samples, no library, no licence. They are placed
  from the cut itself (`docs/media/out/timeline.json`), so they cannot drift from the picture:

| Time                     | Cue           | Moment                         |
| ------------------------ | ------------- | ------------------------------ |
| 0:00.6                   | low thump     | card 1 lands                   |
| 0:06.2                   | swipe         | card → the app                 |
| 0:10.6                   | thump         | "A price is not an exit"       |
| 0:17.6                   | thump         | "Sell the whole position"      |
| 0:24.6                   | swipe         | into the connected wallet      |
| 0:26.6                   | swipe         | the demo list scrolls          |
| 0:29.7                   | tap           | USDC opens its exit detail     |
| 0:32.6                   | two-note rise | the plan lands at 50%, $925.20 |
| 0:34.3                   | swipe         | wallet chooser                 |
| 0:35.4                   | swipe         | Phantom's sign sheet           |
| 0:37.4                   | tap           | **Confirm**                    |
| 0:38.3                   | chime         | **Exit plan armed**            |
| 0:41.5 / 0:47.5 / 0:53.5 | thump         | card cuts                      |

## Recording the voice

- One line per scene. A stumble costs one line, not the take.
- Read slightly **under** the scene length. Silence at the end of a scene is fine; a clipped last word
  is not.
- Same distance and tone every line. A USB headset beats a laptop microphone; a blanket over the desk
  beats a bare room.
- Say "eighteen thousand five hundred", not digit by digit. "USD C", not "U-S-D-C".
- Never say "guaranteed", "risk-free", or "you will get". The app says _estimate_; the voice should too.

## Mix and export

- Pictures: `realize-demo-v1.0.14-silent.mp4` — 1080×1920, 30 fps, no audio.
- Pictures with cues: `realize-demo-v1.0.14-with-sfx.mp4` — import **this** one and add the voice on top.
- Separate track: `realize-demo-sfx-v1.0.14.wav` if you would rather place the cues yourself.
- Narration −16 LUFS, peaks under −3 dB. Music bed −28 to −24 LUFS, ducked 6 dB while speaking.
- One calm, mid-tempo track, no vocal, no drop. This is an explainer, not a montage.
- Export 1080×1920, 30 fps, H.264 ~10 Mbps, AAC 192 kbps. Name it `realize-demo-v1.0.14.mp4`.
- Watch the export once with headphones before uploading: every scene audible, no clipping, the
  signature line on screen long enough to read, and the taps still landing on the taps.

## Upload

- YouTube, **unlisted**, 1080p. Title: `Realize — what your bags are actually worth (Solana Mobile)`.
- Description: one paragraph, repo link, "Market data by CoinGecko", "the demo wallet is labelled and
  the recording uses an empty wallet".
- Then add the link to `README.md` under the download line and to the submission form.

## Optional: the one shot worth re-recording

The hero interaction is the slider, and on the existing recording it sits at 100% and is never dragged.
If you have five minutes with the phone: open a demo token, drag the slider slowly from 100% down to
25% and back, and stop. Send me that clip and I will splice it into scene 7 — the scene is 2.4 s, so a
4-second piece of footage is plenty.

## What the video must never claim

- That a signature broadcast anything. It signs a memo; `docs/DEVICE-QA.md` records what was on screen.
- That the numbers are quotes. They are estimates from indexed pool reserves.
- That the watcher fired. It has not been triggered on hardware yet; scene 10 says "armed", not "fired".
