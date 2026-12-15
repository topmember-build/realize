// Builds the Realize demo master: six animated cards + phone footage, 1080x1920, 30 fps.
//
// Run: node scripts/demo/build.mjs
//
// The cut is the single source of truth. Scene durations produce docs/media/out/timeline.json, and
// scripts/demo/sfx.mjs reads that file to place every sound, so the picture and the track cannot
// drift apart: change a scene here and the audio moves with it.
//
// Renders live in docs/media/out (git-ignored). Masters go to Downloads, never into the repo.
//
// Two rules keep the image honest at 1080p:
//   1. Text is never scaled. Card layers are overlaid at integer positions and only translated and
//      faded, so two frames of the same line are pixel-identical apart from their offset.
//   2. Footage is never resampled while it moves. The phone sits on an oversized canvas and the
//      camera move is a crop window stepped in whole pixels, so screen text stays as sharp as the
//      frame it was captured on.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync, statSync, renameSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// The phone recording. If it is missing, `realize-source-136s.mp4` in Downloads is the same file.
const SRC = 'C:/Users/user/Downloads/document_5839298778133176304.mp4'
const OUT = 'C:/Users/user/AppData/Local/Temp/opencode/realize-demo'
const CARDS = 'C:/Users/user/Documents/Default Project/realize/docs/media/out'
const SILENT = 'C:/Users/user/Downloads/realize-demo-v1.0.14-r4-silent.mp4'
const MIXED = 'C:/Users/user/Downloads/realize-demo-v1.0.14-r4-with-sfx.mp4'
const WAV = 'C:/Users/user/Downloads/realize-demo-sfx-v1.0.14-r4.wav'
const TIMELINE = join(CARDS, 'timeline.json')
const FONT_BOLD = 'C:/Windows/Fonts/segoeuib.ttf'.replace(':', '\\:')
const FONT = 'C:/Windows/Fonts/segoeui.ttf'.replace(':', '\\:')

// Cues are seconds inside their scene, measured against the source footage. They are the only
// timing the audio knows about; sfx.mjs adds nothing of its own.
//
// Scene lengths are set from the narration, not the other way round: docs/DEMO-SCRIPT.md holds one
// line per scene, scripts/demo/vo.mjs measures each line and fails if it does not fit its scene with
// air on both sides. Change a duration here, run `node scripts/demo/vo.mjs`, and it will tell you
// which line no longer fits.
const scenes = [
  { id: 's01', card: 1, dur: 9.6, fadeIn: 0.5, cues: [{ at: 0.6, kind: 'thump' }] },
  {
    id: 's02',
    from: 0.0,
    to: 4.1,
    chapter: '00 / THE WALLET',
    caption: 'Two numbers, one wallet.',
    cues: [{ at: 0.2, kind: 'swipe' }],
  },
  { id: 's03', card: 2, dur: 9.4, cues: [{ at: 0.6, kind: 'thump' }] },
  {
    id: 's04',
    from: 4.4,
    to: 8.4,
    chapter: '00 / THE WALLET',
    caption: 'Seven positions. Two cannot be sold.',
    // The scrolled list: AIRX -100%, TRLLN -98%, MOONPUP -64%, PTS, SOL, SKR, USDC.
    cues: [{ at: 0.8, kind: 'swipe' }],
  },
  { id: 's05', card: 3, dur: 9.8, cues: [{ at: 0.6, kind: 'thump' }] },
  {
    id: 's06',
    from: 43.8,
    to: 49.0,
    chapter: '01 / THE MODEL',
    caption: 'Paper value, realizable value.',
    // The demo home: hero pair, the position list, then "How we get this number" and the CoinGecko line.
    cues: [{ at: 0.2, kind: 'swipe' }],
  },
  { id: 's07', card: 4, dur: 9.8, cues: [{ at: 0.6, kind: 'thump' }] },
  {
    id: 's08',
    from: 49.2,
    to: 54.4,
    chapter: '01 / THE MODEL',
    caption: 'Pool by pool, fees included.',
    // USDC opens at 49.6; the 100% slider and payout split follow, then the pools and the target chips.
    cues: [
      { at: 0.6, kind: 'tap' },
      { at: 3.0, kind: 'swipe' },
    ],
  },
  { id: 's09', card: 5, dur: 10.4, cues: [{ at: 0.6, kind: 'thump' }] },
  { id: 's10', card: 6, dur: 8.6, cues: [{ at: 0.6, kind: 'thump' }] },
  { id: 's11', card: 8, dur: 9.0, cues: [{ at: 0.6, kind: 'thump' }] },
  {
    id: 's12',
    from: 29.6,
    to: 34.8,
    chapter: '02 / THE WALLET',
    caption: 'One consent sheet. The keys stay put.',
    // Phantom's sheet has been up since 29.1; the Connect button is live from 31.5.
    cues: [{ at: 2.4, kind: 'tap' }],
  },
  {
    id: 's13',
    from: 37.8,
    to: 41.4,
    chapter: '02 / THE WALLET',
    caption: 'Demo wallet: the whole flow, no funds.',
    // The labelled demo takes over at 37.9 and the connected toast fires; pricing starts at 41.0.
    cues: [{ at: 0.5, kind: 'success' }],
  },
  {
    id: 's14',
    from: 41.4,
    to: 43.8,
    hold: 2.4,
    chapter: '02 / THE WALLET',
    caption: 'A real wallet, nothing priceable.',
    // Loading at 41.4, "Nothing we can price in this wallet" from 42.1. The screen is still, so it holds.
    cues: [{ at: 0.8, kind: 'swipe' }],
  },
  {
    id: 's15',
    from: 113.9,
    to: 118.2,
    hold: 0.8,
    chapter: '03 / THE PLAN',
    caption: 'Phantom signs a memo. Nothing broadcast.',
    // The sheet is up from 113.8 and closes at 118.3; Confirm is pressed at 117.5.
    cues: [
      { at: 0.4, kind: 'swipe' },
      { at: 3.6, kind: 'tap' },
    ],
  },
  {
    id: 's16',
    from: 118.8,
    to: 125.0,
    chapter: '03 / THE PLAN',
    caption: 'Signed, armed, re-priced every five minutes.',
    // The signed-memo toast sits at the foot of the detail page from 118.9.
    cues: [{ at: 0.2, kind: 'success' }],
  },
  {
    id: 's17',
    from: 125.4,
    to: 128.6,
    chapter: '03 / THE PLAN',
    caption: 'The plan lives on the home screen.',
    // Home scrolled at 125.6, back at the top with the demo toast by 127.0.
    cues: [{ at: 0.2, kind: 'swipe' }],
  },
  {
    id: 's18',
    from: 128.6,
    to: 130.6,
    hold: 1.0,
    chapter: '03 / THE PLAN',
    caption: 'The number is not the money.',
    // The in-app explainer, still on screen at 130.6; the recorder stops at 131.
    cues: [{ at: 0.3, kind: 'swipe' }],
  },
  { id: 's19', card: 7, dur: 10.6, cues: [{ at: 0.6, kind: 'thump' }] },
  { id: 's20', card: 9, dur: 8.0, cues: [{ at: 0.6, kind: 'thump' }] },
  { id: 's21', card: 10, dur: 10.4, fadeOut: 0.6, cues: [{ at: 0.6, kind: 'thump' }] },
]

const duration = (scene) => (scene.card ? scene.dur : scene.to - scene.from + (scene.hold ?? 0))

let clock = 0
for (const scene of scenes) {
  scene.start = clock
  scene.dur = duration(scene)
  clock += scene.dur
  scene.end = clock
}
const TOTAL = clock
const FPS = 30

mkdirSync(OUT, { recursive: true })
mkdirSync(join(OUT, 'scenes'), { recursive: true })

writeFileSync(
  TIMELINE,
  JSON.stringify(
    {
      total: TOTAL,
      fps: FPS,
      scenes: scenes.map((s) => ({
        id: s.id,
        start: s.start,
        end: s.end,
        dur: s.dur,
        card: s.card ?? null,
        chapter: s.chapter ?? null,
        caption: s.caption ?? null,
        cueTimes: (s.cues ?? []).map((c) => ({ ...c, at: Number((s.start + c.at).toFixed(3)) })),
        cues: s.cues ?? [],
      })),
    },
    null,
    2,
  ),
)

const run = (args) => {
  try {
    // -nostdin matters: when this build is piped into anything, an ffmpeg reading stdin blocks.
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args], {
      stdio: 'inherit',
      cwd: OUT,
    })
  } catch (error) {
    console.error('ffmpeg failed:', args.join(' '))
    throw error
  }
}

// DRY=1 stops once the timeline is written. vo.mjs reads that file to measure every line against the
// scene it sits in, so the durations can be settled before ten minutes of rendering.
if (process.env.DRY) {
  console.log(`dry run: ${TOTAL.toFixed(2)}s, ${scenes.length} scenes, timeline written`)
  process.exit(0)
}

const probe = (args) => execFileSync('ffprobe', ['-v', 'error', ...args], { encoding: 'utf8' }).trim()

const text = (name, body) => {
  writeFileSync(join(OUT, name), body, 'utf8')
  return name
}

// A 1080x4 teal strip: sliding it in from the left draws a progress rule at constant speed.
const BAR = join(OUT, 'bar.png')
if (!existsSync(BAR)) {
  run(['-f', 'lavfi', '-i', 'color=c=0x2fe3c4@0.55:s=1080x4', '-frames:v', '1', BAR])
}

// The device frame the screen sits in, drawn once by scripts/demo/phoneframe.mjs.
const SHADOW = join(CARDS, 'phone-shadow.png')
const BEZEL = join(CARDS, 'phone-bezel.png')
const MASK = join(CARDS, 'phone-mask.png')
const SCREEN_FADE = join(CARDS, 'phone-fade.png')
if (![SHADOW, BEZEL, MASK, SCREEN_FADE].every((f) => existsSync(f))) {
  execFileSync('node', ['scripts/demo/phoneframe.mjs', CARDS], { stdio: 'inherit' })
}

const base = [
  '-r',
  '30',
  '-pix_fmt',
  'yuv420p',
  '-c:v',
  'libx264',
  '-preset',
  'medium',
  '-crf',
  '17',
  '-movflags',
  '+faststart',
]

// Cards reveal in reading order: kicker, each headline, row, note and footer on its own beat, spread
// across the scene so the card is still assembling while the viewer reads it. Units are whatever
// cards.html lists, so the page and the film cannot drift apart.
const STEP = 0.42
const FADE = 0.6
const RISE = 26
// A slow rise across the scene keeps the frame alive after the last unit lands. The offset is a whole
// pixel so type is never resampled, and it is eased so the card is moving fastest where the eye is
// most likely to be reading; the progress rule stays pinned to the frame, not the card.
const DRIFT = 44
const driftExpr = (dur) => {
  const u = `(t/${dur.toFixed(3)})`
  return `-round(${DRIFT}*${u}*${u}*(3-2*${u}))`
}

const frames = (seconds) => Math.round(seconds * FPS)
const files = []

// ONLY=s05,s06 re-renders just those scenes, then reassembles the cut from whatever is on disk.
// AUDIO_ONLY=1 keeps the picture and rebuilds the score, for when only cues have moved.
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',').map((s) => s.trim())) : null
const audioOnly = process.env.AUDIO_ONLY === '1'

for (const scene of scenes) {
  const out = join(OUT, 'scenes', `${scene.id}.mp4`)
  const dur = scene.dur
  if (audioOnly) {
    if (!existsSync(out)) throw new Error(`${scene.id} is missing; render it first`)
    files.push(out)
    continue
  }
  if (only && !only.has(scene.id)) {
    if (!existsSync(out)) throw new Error(`${scene.id} is missing; render it too`)
    files.push(out)
    continue
  }

  if (scene.card) {
    const plate = join(CARDS, `plate${scene.card}.png`)
    const units = readdirSync(CARDS)
      .filter((f) => f.startsWith(`u${scene.card}-`) && f.endsWith('.png'))
      .sort((a, b) => Number(a.split('-')[1].replace('.png', '')) - Number(b.split('-')[1].replace('.png', '')))
      .map((f) => join(CARDS, f))
    if (!units.length) throw new Error(`no layers for card ${scene.card}; run scripts/demo/layers.mjs`)

    const graph = []
    let last = 'bg'
    graph.push('[0:v]format=rgba,setsar=1[bg]')
    units.forEach((_, i) => {
      // The last unit must finish inside the scene even on a short card.
      const raw = 0.18 + i * STEP
      const at = Math.min(raw, Math.max(0.18, dur - FADE - 0.35))
      const p = `min(1,max(0,(t-${at.toFixed(2)})/${FADE}))`
      graph.push(`[${i + 1}:v]format=rgba,fade=t=in:st=${at.toFixed(2)}:d=${FADE}:alpha=1[u${i}]`)
      graph.push(`[${last}][u${i}]overlay=x=0:y='${RISE}*(1-${p})':format=auto[v${i}]`)
      last = `v${i}`
    })
    // The card lifts into a taller canvas and the window crops it back: a whole-pixel drift with no
    // resampling. The bar is drawn after the crop so the progress rule belongs to the frame.
    graph.push(`color=c=black:s=1080x1944:r=${FPS}:d=${dur.toFixed(3)}[canvas]`)
    graph.push(`[canvas][${last}]overlay=x=0:y='${driftExpr(dur)}'[drifted]`)
    graph.push('[drifted]crop=1080:1920:0:0[card]')
    graph.push(`[card][${units.length + 1}:v]overlay=x='-1080+1080*t/${dur.toFixed(3)}':y=1916:format=auto[bar]`)
    last = 'bar'
    if (scene.fadeIn) {
      graph.push(`[${last}]fade=t=in:st=0:d=${scene.fadeIn}[fin]`)
      last = 'fin'
    }
    if (scene.fadeOut) {
      graph.push(`[${last}]fade=t=out:st=${(dur - scene.fadeOut).toFixed(2)}:d=${scene.fadeOut}[fout]`)
      last = 'fout'
    }

    const args = []
    for (let i = 0; i < units.length + 2; i += 1) {
      const input = i === 0 ? plate : i === units.length + 1 ? BAR : units[i - 1]
      args.push('-loop', '1', '-framerate', String(FPS), '-t', dur.toFixed(3), '-i', input)
    }
    run([
      ...args,
      '-filter_complex',
      graph.join(';'),
      '-map',
      `[${last}]`,
      '-frames:v',
      String(frames(dur)),
      ...base,
      out,
    ])
  } else {
    const chapter = text(`chapter-${scene.id}.txt`, scene.chapter)
    const caption = text(`caption-${scene.id}.txt`, scene.caption)
    const rise = 'min(1,max(0,(t-0.18)/0.42))'
    const chapterRise = 'min(1,max(0,(t-0.06)/0.34))'
    // The phone sits at y=96 on a 1200x2160 canvas and the crop window walks down 44 px across the
    // scene, which reads as the camera easing upward. Moving the window is the only camera move that
    // resamples nothing, so UI text stays sharp.
    // The phone is sized so its whole body clears the caption band: a 757x1600 screen at y=96 sits
    // inside an 8 px bezel, so the device ends at 1704 and leaves 36 px of air above the band at 1740.
    // A taller frame would have its bottom edge sliced off by the band, which reads as a mistake.
    const pan = `44*min(1,max(0,t/${dur.toFixed(3)}))`
    const graph = [
      // Some beats are a still screen: clone the last frame instead of cutting the beat short.
      `[0:v]trim=start=${scene.from}:end=${scene.to},setpts=PTS-STARTPTS${scene.hold ? `,tpad=stop_mode=clone:stop_duration=${scene.hold}` : ''},fps=${FPS},split=2[a][b]`,
      '[a]scale=1200:2160:force_original_aspect_ratio=increase,crop=1200:2160,boxblur=90:3,eq=brightness=-0.4:saturation=0.62[bg]',
      // The recording is a bare screen capture: it ends mid-row. The bezel, rounded mask and shadow
      // turn it into a phone, so the last row reads as the bottom of a device rather than a crop.
      '[bg][2:v]overlay=213:104[bg2]',
      '[bg2][3:v]overlay=213:88[bz]',
      '[b]scale=757:1600:flags=lanczos,format=rgba[raw]',
      '[raw][5:v]overlay=0:1536[lit]',
      '[lit][4:v]alphamerge[scr]',
      '[bz][scr]overlay=221:96[v0]',
      `[v0]crop=1080:1920:x=60:y='${pan}'[v1]`,
      '[v1]drawbox=x=0:y=1740:w=1080:h=180:color=black@0.66:t=fill[v2]',
      `[v2]drawtext=fontfile='${FONT_BOLD}':textfile=${chapter}:x=88:y=1754:fontsize=22:fontcolor=0x2fe3c4:alpha='${chapterRise}'[v3]`,
      `[v3]drawtext=fontfile='${FONT}':textfile=${caption}:x=88:y='1792+20*(1-${rise})':fontsize=30:fontcolor=0xf2f7f5:alpha='${rise}'[v4]`,
      `[v4][1:v]overlay=x='-1080+1080*t/${dur.toFixed(3)}':y=1916:format=auto[v5]`,
    ].join(';')
    run([
      '-i',
      SRC,
      '-loop',
      '1',
      '-framerate',
      String(FPS),
      '-t',
      dur.toFixed(3),
      '-i',
      BAR,
      '-loop',
      '1',
      '-framerate',
      String(FPS),
      '-t',
      dur.toFixed(3),
      '-i',
      SHADOW,
      '-loop',
      '1',
      '-framerate',
      String(FPS),
      '-t',
      dur.toFixed(3),
      '-i',
      BEZEL,
      '-loop',
      '1',
      '-framerate',
      String(FPS),
      '-t',
      dur.toFixed(3),
      '-i',
      MASK,
      '-loop',
      '1',
      '-framerate',
      String(FPS),
      '-t',
      dur.toFixed(3),
      '-i',
      SCREEN_FADE,
      '-filter_complex',
      graph,
      '-map',
      '[v5]',
      '-frames:v',
      String(frames(dur)),
      ...base,
      out,
    ])
  }

  const seconds = Number(probe(['-show_entries', 'format=duration', '-of', 'csv=p=0', out]))
  const got = Number(
    probe(['-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', out]),
  )
  console.log(`${scene.id}  ${seconds.toFixed(3)}s  ${got} frames  ${Math.round(statSync(out).size / 1024)} KB`)
  if (got !== frames(dur)) throw new Error(`${scene.id}: expected ${frames(dur)} frames, got ${got}`)
  files.push(out)
}

const list = join(OUT, 'list.txt')
writeFileSync(list, files.map((f) => `file '${f}'`).join('\n'), 'utf8')

// Write beside the target and rename: a player holding the old file cannot fail the render.
const staged = `${SILENT}.staging.mp4`
run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', staged])
try {
  renameSync(staged, SILENT)
} catch {
  const alt = SILENT.replace('.mp4', '-2.mp4')
  renameSync(staged, alt)
  console.log('note: silent master was locked, wrote', alt)
}
console.log('silent', probe(['-show_entries', 'format=duration,size', '-of', 'default=nw=1', SILENT]))

execFileSync('node', ['scripts/demo/sfx.mjs'], { stdio: 'inherit' })

if (!existsSync(WAV)) throw new Error('sfx track missing')
const mixedStaged = `${MIXED}.staging.mp4`
run([
  '-i',
  SILENT,
  '-i',
  WAV,
  '-map',
  '0:v',
  '-map',
  '1:a',
  '-c:v',
  'copy',
  '-c:a',
  'aac',
  '-b:a',
  '192k',
  '-shortest',
  '-movflags',
  '+faststart',
  mixedStaged,
])
try {
  renameSync(mixedStaged, MIXED)
} catch {
  const alt = MIXED.replace('.mp4', '-2.mp4')
  renameSync(mixedStaged, alt)
  console.log('note: mixed master was locked, wrote', alt)
}
console.log('mixed', probe(['-show_entries', 'format=duration', '-of', 'default=nw=1', MIXED]))
