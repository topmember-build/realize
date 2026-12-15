// The voice-over, measured against the cut.
//
//   node scripts/demo/vo.mjs            # checks every line, rewrites docs/DEMO-SCRIPT.md
//   node scripts/demo/vo.mjs --check    # checks only, exits non-zero when a line does not fit
//
// The narration used to be prose with a guess beside it ("about 150 words per minute"), and the
// guess was wrong: several lines needed 190+ wpm to fit their scene, so a real read ran past the
// cut. This file is the fix. Every line lives here with the scene it belongs to, and its length is
// estimated from syllables and the pauses the punctuation forces, not from words per minute. A line
// that does not fit its scene with air on both sides fails the build.
//
// The estimate is deliberately conservative: 3.9 syllables a second is a calm presentational pace,
// and full stops are charged 0.30 s. If a take comes in shorter than the table, that is fine — it
// leaves room. If it comes in longer, the line needs fewer words, not a longer scene.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const TIMELINE = join(ROOT, 'docs/media/out/timeline.json')
const DOC = join(ROOT, 'docs/DEMO-SCRIPT.md')

const SYL_PER_SEC = 3.9
const STOP = 0.3
const COMMA = 0.1
const BASE = 0.12
const LEAD = 0.35
const TAIL = 0.35
const TIGHT = 0.35

// One line per scene. The keys are the scene ids in scripts/demo/build.mjs; a missing or extra key
// is an error, so a re-cut cannot silently orphan a line.
const lines = {
  s01: 'Your wallet says eighteen thousand dollars. Sell today, six thousand and sixty-five.',
  s02: 'Same wallet, same prices, two numbers.',
  s03: "A price is not an exit. Thin pools can't absorb a full sell.",
  s04: 'Sell the whole position — every pool CoinGecko indexes, deepest first, fees included.',
  s05: 'Nothing to price.',
  s06: 'So the demo takes over.',
  s07: 'Paper, depth, and the sale.',
  s08: 'Arm your target.',
  s09: 'Phantom signs a memo. Nothing is broadcast.',
  s10: 'Signed and armed.',
  s12: 'This belongs on a phone. Seeker Connect hands the app a session, not a seed phrase.',
  s13: 'The keys never ship. They live in a Worker, and CI scans the APK for them.',
  s14: "Realize. What your bags are actually worth. The repo's in the description.",
}

const picture = {
  s01: 'Card: **$18,535.88** on paper → **$6,065.16** if sold, −67%.',
  s02: 'The app on the labelled demo wallet: the same two numbers, then the first positions.',
  s03: 'Card: **A price is not an exit.** Three reasons.',
  s04: 'Card: **Sell the whole position. Pool by pool.** Four steps.',
  s05: 'Phone: **"Nothing we can price in this wallet"**, then the demo portfolio replaces it.',
  s06: 'The demo list scrolls: AIRX −100%, TRLLN −98%, MOONPUP −64%, paper beside real.',
  s07: 'USDC exit detail: $1,850.00 paper → **$1,845.34** real, 0.3% impact, the 100% slider.',
  s08: 'The target chips at 50%, then **Arm exit plan · $925.00**.',
  s09: "Phantom's **Sign message** sheet: the memo `realize:exit:v1:…:target=925USD`, then **Confirm**.",
  s10: '**Exit plan armed** with the signature, the target still 50%.',
  s12: 'Card: **An exit you can price from anywhere.** Seeker Connect, one memo signature, the proxy.',
  s13: 'Card: **The key never ships.** Worker-side keys, CI scanning the bundle, the native template.',
  s14: 'Closing card: realize, the four chips, repo link, "Opens on a labelled demo wallet".',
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

const doc = `# Realize — demo script (shot for shot)

Generated by \`scripts/demo/vo.mjs\` from the cut itself. Do not hand-edit the tables: change the
line in that file, run \`node scripts/demo/vo.mjs\`, and the timings are recomputed and checked.

Two masters, same picture (${clock(timeline.total)}, ${timeline.fps} fps, 1080×1920):

- **\`realize-demo-v1.0.14-r2-silent.mp4\`** — no audio.
- **\`realize-demo-v1.0.14-r2-with-sfx.mp4\`** — the same cut with the interaction sounds attached.

## How to record it

Record over the **with-SFX** file. One line per scene, placed at the **In** time, and the take must
finish inside the **Speak** column — that column is the length the scene holds, with room for breath on
both sides. It is a ceiling, not a target: ending half a second early is normal. If a take is longer,
re-take it shorter; never slow the picture down and never let a line run into the next scene.

1. New video project in Clipchamp, import **\`realize-demo-v1.0.14-r2-with-sfx.mp4\`**, drop it on the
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
pools that would actually absorb the sell. The proof at the end is a real signature from an empty
wallet on a Nokia 2.3, not a mock-up.

## Scenes

| # | In | Out | Speak | Picture | Narration | Air |
|---|----|-----|-------|---------|-----------|-----|
${table}

${words} words in ${clock(timeline.total)}, ${((speech / timeline.total) * 100).toFixed(0)}% of the cut spent speaking. Scenes 2 and 5–10 are the real app, recorded on the Nokia 2.3 the APK is tested on. Nothing in the video is a mock or a re-creation.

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

- Pictures: \`realize-demo-v1.0.14-r2-silent.mp4\` — 1080×1920, 30 fps, no audio.
- Pictures with cues: \`realize-demo-v1.0.14-r2-with-sfx.mp4\` — import **this** one, then add the voice.
- Separate track: \`realize-demo-sfx-v1.0.14-r2.wav\` if you would rather place the cues yourself.
- Narration −16 LUFS, peaks under −3 dB. Music bed −28 to −24 LUFS, ducked 6 dB while speaking.
- One calm, mid-tempo track, no vocal, no drop. This is an explainer, not a montage.
- Export 1080×1920, 30 fps, H.264 ~10 Mbps, AAC 192 kbps. Name it \`realize-demo-v1.0.14-r2.mp4\`.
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
- That the watcher fired. It has not been triggered on hardware yet; scene 10 says "armed", not "fired".
`

const checkOnly = process.argv.includes('--check')
if (!checkOnly) writeFileSync(DOC, doc, 'utf8')

for (const r of rows) {
  const line = `  ${r.scene.id}  ${clock(r.scene.start)}–${clock(r.scene.end)}  line ${r.speak.toFixed(1)}s  air ${r.slack >= 0 ? '+' : ''}${r.slack.toFixed(1)}s`
  console.log(`${r.slack < 0 ? 'OVER ' : r.slack < TIGHT ? 'tight' : 'ok   '}${line}`)
}

if (problems.length) {
  console.error(`\n${problems.length} line(s) do not fit their scene. Cut words or lengthen the scene:`)
  for (const p of problems)
    console.error(`  ${p.scene.id}: needs ${(p.speak + LEAD + TAIL).toFixed(2)}s, has ${p.window.toFixed(2)}s`)
  process.exit(1)
}
if (tight.length) console.warn(`\n${tight.length} line(s) are within ${TIGHT}s of the end of their scene.`)
console.log(
  `\ntotal ${clock(timeline.total)} · ${words} words · ${((speech / timeline.total) * 100).toFixed(0)}% speaking${checkOnly ? '' : ` · wrote ${DOC}`}`,
)
