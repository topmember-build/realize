// The voice-over, measured against the cut.
//
//   node scripts/demo/vo.mjs            # checks every line, rewrites docs/DEMO-SCRIPT.md
//   node scripts/demo/vo.mjs --check    # checks only, exits non-zero when a line does not fit
//
// Every line lives here with the scene it belongs to, and its length is estimated from syllables and
// the pauses the punctuation forces. Two rules are enforced, and both have burned this project:
//
//   1. A line must fit its scene with air on both sides. The first script needed 190+ wpm to fit, so
//      a real read ran past the picture.
//   2. A scene must not hold much more than its line. The second cut left two seconds of silence on
//      card after card, which reads as a video that has stopped talking.
//
// The pace is calibrated from the author's own recording, not from a guess: decoding the Clipchamp
// export of the 65.7 s cut and measuring speech runs against the scene windows gives 4.7 syllables a
// second, with the detector clipping the soft edges of each run. 4.5 is used here, which leaves a
// little headroom without turning the read into a rush.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const TIMELINE = join(ROOT, 'docs/media/out/timeline.json')
const DOC = join(ROOT, 'docs/DEMO-SCRIPT.md')

const SYL_PER_SEC = 4.5
const STOP = 0.3
const COMMA = 0.1
const BASE = 0.12
const LEAD = 0.35
const TAIL = 0.35
const TIGHT = 0.35
const AIRY = 1.8

// One line per scene. The keys are the scene ids in scripts/demo/build.mjs; a missing or extra key
// is an error, so a re-cut cannot silently orphan a line.
const lines = {
  s01: 'Your wallet says eighteen thousand five hundred dollars. Sell the whole position today and it realises six thousand and sixty-five.',
  s02: 'Two numbers: what it claims, and what a sale pays.',
  s03: 'A price is not an exit. The quote you see is the last trade; your sell is the next one, and it walks the price down pool by pool.',
  s04: 'Seven positions, and two cannot be sold.',
  s05: 'So Realize prices the sale, not the price: every pool CoinGecko indexes, deepest first, each fee taken, capped at 99.9% of the deepest reserve.',
  s06: 'Paper value, realizable value, and the method underneath.',
  s07: 'Sold in full into three pools it returns one thousand eight hundred and forty-five. The four dollars and sixty-six cents it costs is the honest number.',
  s08: 'The payout split, the pools it drew on, and the target you would still sell at.',
  s09: 'And what this is not: not a quote, not a route, not a guarantee, and not a trigger. The plan is armed and re-priced; it has never fired on hardware.',
  s10: 'This belongs on the phone. Seeker Connect hands the app a session, never a seed phrase, and the wallet keeps the keys.',
  s11: 'The CoinGecko and RPC keys live in a Cloudflare Worker, never in the APK. CI scans the bundle before it signs.',
  s12: 'One consent sheet, naming the proxy. The keys stay in the wallet.',
  s13: 'The labelled demo takes over.',
  s14: 'A real wallet with nothing priceable. It says so.',
  s15: 'Phantom signs a memo naming the target, and broadcasts nothing.',
  s16: 'Signed, armed, and re-priced every five minutes, with the signature kept on the plan.',
  s17: 'The plan sits on the home screen.',
  s18: 'The number is not the money.',
  s19: 'Every five minutes the proxy re-prices and compares the result with your target. It is a heads-up, not a trade: nothing here can sign for you.',
  s20: 'Install the APK from Releases on any Android phone. Android 7 and up, 32-bit and 64-bit, signed by CI.',
  s21: 'Realize. What your bags are actually worth. Native Android, price data by CoinGecko, and the repo and the APK are in the description.',
}

const picture = {
  s01: 'Card 1: **$18,535.88** on paper → **$6,065.16** if sold, −67%.',
  s02: 'The demo home: **THE WALLET SAYS** $18,535.88 over **YOU COULD EXIT WITH** $6,065.16.',
  s03: 'Card 2: **A price is not an exit.** Three reasons.',
  s04: 'The scrolled list: AIRX −100%, TRLLN −98%, MOONPUP −64%, then PTS, SOL, SKR, USDC.',
  s05: 'Card 3: **Sell the whole position. Pool by pool.** Four steps.',
  s06: 'The demo home again: both hero cards, the seven positions, **How we get this number**, Market data by CoinGecko.',
  s07: 'Card 4: **One position, worked out.** $1,850.00 in, $1,845.34 out, 0.3% impact, three pools.',
  s08: 'USDC exit detail: the 100% slider, the payout split, **WHERE THE DEPTH IS**, then the 25/50/75 chips and **Arm exit plan**.',
  s09: 'Card 5: **What this is not.** Quote, route, guarantee, trigger.',
  s10: 'Card 6: **An exit you can price from anywhere.** Seeker Connect, one memo signature, the proxy.',
  s11: 'Card 8: **The key never ships.** Worker-held keys, the CI scan, a template build signed in Actions.',
  s12: 'Phantom’s connect sheet naming `realize-proxy.topmemberdidit.workers.dev`, **Account 1**, then **Connect**.',
  s13: 'The labelled demo portfolio takes over; the “Demo portfolio · wallet connected” toast fires.',
  s14: '**Nothing we can price in this wallet** on a real, empty wallet, with the demo button underneath.',
  s15: 'Phantom’s **Sign message** sheet: the memo `realize:exit:v1:…:target=925USD`, then **Confirm**.',
  s16: 'USDC detail with the signed-memo toast, `3onih2qtw…`, and the same $1,845.34.',
  s17: 'Home scrolled with the demo toast, then the top of the home screen.',
  s18: 'The in-app explainer: **The number is not the money.**',
  s19: 'Card 7: **Armed means watched.** Five-minute cron, target comparison, keys stay put.',
  s20: 'Card 9: **Four minutes, no funds.** Install, demo wallet, connect, About.',
  s21: 'Card 10: closing: realize, the four chips, repo link, “Opens on a labelled demo wallet”.',
}

function syllables(word) {
  const clean = word.replace(/[^A-Za-z]/g, '')
  if (!clean) return 0
  // Acronyms are read letter by letter: APK, CI, RPC.
  if (clean.length <= 4 && clean === clean.toUpperCase()) return clean.length
  const w = clean.toLowerCase()
  if (w.length <= 3) return 1
  const groups = w.match(/[aeiouy]+/g) ?? []
  let n = groups.length
  // A silent final "e" ("sale", "price") does not get its own beat; "le" after a consonant does.
  if (/[^aeiouy]e$/.test(w) && !/[^aeiouy]le$/.test(w) && n > 1) n -= 1
  // "-ed" after a consonant sound is one beat, not two ("priced", "signed").
  if (/[^td]ed$/.test(w) && n > 1) n -= 1
  return Math.max(1, n)
}

function spoken(text) {
  const words = text.split(/\s+/).filter(Boolean)
  const syl = words.reduce((sum, w) => sum + syllables(w), 0)
  const stops = (text.match(/[.!?]/g) ?? []).length
  const commas = (text.match(/[,;:—]/g) ?? []).length
  return BASE + syl / SYL_PER_SEC + Math.max(0, stops - 1) * STOP + commas * COMMA
}

const clock = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`

const timeline = JSON.parse(readFileSync(TIMELINE, 'utf8'))
const scenes = timeline.scenes

const ids = new Set(scenes.map((s) => s.id))
for (const id of Object.keys(lines))
  if (!ids.has(id)) throw new Error(`vo.mjs has a line for ${id}, which is not in the cut`)
for (const id of ids) if (!lines[id]) throw new Error(`the cut has ${id} with no line in vo.mjs`)

const rows = scenes.map((scene) => {
  const line = lines[scene.id]
  const speak = spoken(line)
  const window = scene.dur
  const slack = window - speak - LEAD - TAIL
  return { scene, line, speak, window, slack, picture: picture[scene.id] ?? '' }
})

const problems = rows.filter((r) => r.slack < 0)
const tight = rows.filter((r) => r.slack >= 0 && r.slack < TIGHT)
const airy = rows.filter((r) => r.slack > AIRY)
const words = rows.reduce((n, r) => n + r.line.split(/\s+/).filter(Boolean).length, 0)
const speech = rows.reduce((n, r) => n + r.speak, 0)

const table = rows
  .map((r, i) => {
    const [inStart, inEnd] = [clock(r.scene.start), clock(r.scene.end)]
    const air = r.slack >= 0 ? `+${r.slack.toFixed(1)} s` : `${r.slack.toFixed(1)} s OVER`
    return `| ${i + 1} | ${inStart} | ${inEnd} | ${r.speak.toFixed(1)} s | ${r.picture} | "${r.line.replace(/\|/g, '/')}" | ${air} |`
  })
  .join('\n')

const cueKinds = { thump: 'low thump', swipe: 'swipe', tap: 'tap', arm: 'two-note rise', success: 'chime' }
const cueRows = scenes
  .flatMap((s) => (s.cueTimes ?? []).map((c) => ({ at: c.at, kind: c.kind })))
  .sort((a, b) => a.at - b.at)
  .map((c) => `| ${clock(c.at)} | ${cueKinds[c.kind] ?? c.kind} |`)
  .join('\n')

const cardScenes = scenes.filter((s) => s.card).map((s) => s.id)
const footage = scenes.filter((s) => !s.card).map((s) => s.id)
const range = (ids) => {
  const numbers = ids.map((id) => Number(id.slice(1)))
  const out = []
  for (const n of numbers) {
    const last = out[out.length - 1]
    if (last && last[1] === n - 1) last[1] = n
    else out.push([n, n])
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ')
}

const doc = `# Realize — demo script (shot for shot)

Generated by \`scripts/demo/vo.mjs\` from the cut itself. Do not hand-edit the tables: change the
line in that file, run \`node scripts/demo/vo.mjs\`, and the timings are recomputed and checked.

Two masters, same picture (${clock(timeline.total)}, ${timeline.fps} fps, 1080×1920):

- **\`realize-demo-v1.0.14-r4-silent.mp4\`** — no audio.
- **\`realize-demo-v1.0.14-r4-with-sfx.mp4\`** — the same cut with the interaction sounds attached.

## How to record it

Record over the **with-SFX** file. One line per scene, placed at the **In** time, and the take must
finish inside the **Speak** column — that column is the length the scene holds, with room for breath on
both sides. It is a ceiling, not a target: ending half a second early is normal. If a take is longer,
re-take it shorter; never slow the picture down and never let a line run into the next scene.

1. New video project in Clipchamp, import **\`realize-demo-v1.0.14-r4-with-sfx.mp4\`**, drop it on the
   timeline at 0:00.
2. Park the playhead at the line's **In** time, press Record, say one line, stop. Clipchamp drops the
   take on the track above the video at the playhead.
3. Look at the take's length on the timeline and compare it with **Speak**. Over — delete it and say it
   again shorter. Under — move on.
4. Leave the SFX track alone. The taps and thumps are already cut to the picture; your voice sits on top.
5. Export once, then check the first ten seconds with headphones before uploading.

- Say **"eighteen thousand five hundred"**, not digit by digit. Say **"USD C"**, not "U-S-D-C".
- Read slightly **under** the scene length. Silence between scenes is invisible; a clipped last word
  is not.
- Same distance and tone every line. A USB headset beats a laptop microphone; a blanket over the desk
  beats a bare room.
- Never say "guaranteed", "risk-free" or "you will get". The app says *estimate*; the voice should too.

## The story in one breath

A wallet shows a number that isn't money. Realize prices the exit instead — on the phone, from the
pools that would actually absorb the sell — then lets you arm a target with one memo signature. The
proof is a real signature from an empty wallet on a Nokia 2.3, not a mock-up.

## Scenes

| # | In | Out | Speak | Picture | Narration | Air |
|---|----|-----|-------|---------|-----------|-----|
${table}

${words} words in ${clock(timeline.total)}, ${((speech / timeline.total) * 100).toFixed(0)}% of the cut spent speaking. Scenes ${range(footage)} are the real app, recorded on the Nokia 2.3 the APK is
tested on; scenes ${range(cardScenes)} are the ten design cards. Nothing in the video is a mock or a re-creation.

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
- **Every sound was synthesised for this cut** — no samples, no library, no licence. They are placed
  from the cut itself (\`docs/media/out/timeline.json\`), so they cannot drift from the picture:

| Time | Cue |
|------|-----|
${cueRows}

## Mix and export

- Pictures: \`realize-demo-v1.0.14-r4-silent.mp4\` — 1080×1920, 30 fps, no audio.
- Pictures with cues: \`realize-demo-v1.0.14-r4-with-sfx.mp4\` — import **this** one, then add the voice.
- Separate track: \`realize-demo-sfx-v1.0.14-r4.wav\` if you would rather place the cues yourself.
- Narration −16 LUFS, peaks under −3 dB. Music bed −28 to −24 LUFS, ducked 6 dB while speaking.
- One calm, mid-tempo track, no vocal, no drop. This is an explainer, not a montage.
- Export 1080×1920, 30 fps, H.264 ~10 Mbps, AAC 192 kbps. Name it \`realize-demo-v1.0.14-r4.mp4\`.
- Watch the export once with headphones: every line inside its scene, no clipping, the signature line
  on screen long enough to read, and each tap still landing on its tap.

## Upload

- YouTube, **unlisted**, 1080p. Title: \`Realize — what your bags are actually worth (Solana Mobile)\`.
- Description: one paragraph, repo link, "Market data by CoinGecko", "the demo wallet is labelled and
  the recording uses an empty wallet".
- Then add the link to \`README.md\` under the download line and to the submission form.

## What the video must never claim

- That a signature broadcast anything. It signs a memo; \`docs/DEVICE-QA.md\` records what was on screen.
- That the numbers are quotes. They are estimates from indexed pool reserves.
- That the watcher fired. It has not been triggered on hardware yet; the narration says "armed", and
  the limits card says so out loud.
`

const checkOnly = process.argv.includes('--check')
if (!checkOnly) writeFileSync(DOC, doc, 'utf8')

for (const r of rows) {
  const state = r.slack < 0 ? 'OVER ' : r.slack < TIGHT ? 'tight' : r.slack > AIRY ? 'AIRY ' : 'ok   '
  console.log(
    `${state}  ${r.scene.id}  ${clock(r.scene.start)}–${clock(r.scene.end)}  line ${r.speak.toFixed(1)}s  air ${r.slack >= 0 ? '+' : ''}${r.slack.toFixed(1)}s`,
  )
}

if (problems.length) {
  console.error(`\n${problems.length} line(s) do not fit their scene. Cut words or lengthen the scene:`)
  for (const p of problems)
    console.error(`  ${p.scene.id}: needs ${(p.speak + LEAD + TAIL).toFixed(2)}s, has ${p.window.toFixed(2)}s`)
}
if (airy.length) {
  console.error(`\n${airy.length} scene(s) hold more than ${AIRY}s of silence after their line:`)
  for (const p of airy) console.error(`  ${p.scene.id}: ${p.slack.toFixed(2)}s of air in ${p.window.toFixed(2)}s`)
}
if (problems.length || airy.length) process.exit(1)
if (tight.length) console.warn(`\n${tight.length} line(s) are within ${TIGHT}s of the end of their scene.`)
console.log(
  `\ntotal ${clock(timeline.total)} · ${words} words · ${((speech / timeline.total) * 100).toFixed(0)}% speaking${checkOnly ? '' : ` · wrote ${DOC}`}`,
)
