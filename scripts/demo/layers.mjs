// Turns the two captures of each card layer into one RGBA layer with exact alpha.
//
// scripts/demo/cards.html renders a unit twice: over black (L) and over white (W). The browser
// composites as c*a + bg*(1-a), so
//
//   L = c*a            W = c*a + 255*(1-a)
//   a = 1 - (W - L)/255    c = L / a
//
// which recovers the transparency the design actually specified — 20% hairlines, dim captions and
// the antialiased edge of every glyph — instead of guessing it with a keyer. A keyer would make the
// hairlines solid and erode the glyph edges, and that is the sort of thing the eye reads as cheap.
//
// The arithmetic is done here on raw pixels rather than in a filter graph: every ffmpeg route we
// tried (unpremultiply, blend expressions) collapsed the colour to its luma on this build.
//
// Run: node scripts/demo/layers.mjs pairs.json docs/media/out
//   pairs.json: { "u1-0": { "black": "…png", "white": "…png" }, … }
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const W = 1080
const H = 1920

const pairsPath = process.argv[2]
const outDir = process.argv[3]
if (!pairsPath || !outDir) {
  console.error('usage: node scripts/demo/layers.mjs pairs.json docs/media/out')
  process.exit(1)
}
mkdirSync(outDir, { recursive: true })

const pairs = JSON.parse(readFileSync(pairsPath, 'utf8'))
const work = mkdtempSync(join(tmpdir(), 'realize-layers-'))
const raw = join(work, 'frame.raw')

const decode = (file) =>
  execFileSync(
    'ffmpeg',
    ['-hide_banner', '-loglevel', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 1024 * 1024 * 64 },
  )

let n = 0
for (const [name, pair] of Object.entries(pairs)) {
  const black = decode(pair.black)
  const white = decode(pair.white)
  if (black.length !== W * H * 3 || white.length !== W * H * 3) {
    throw new Error(`${name}: expected ${W}x${H} rgb24, got ${black.length} bytes`)
  }

  const out = Buffer.alloc(W * H * 4)
  for (let i = 0, p = 0; i < W * H * 3; i += 3, p += 4) {
    // Every channel sees the same (1-a) over white, so one channel is enough to solve for alpha;
    // taking the max keeps alpha from running ahead of any single channel's rounding.
    const d = Math.max(white[i] - black[i], white[i + 1] - black[i + 1], white[i + 2] - black[i + 2])
    const a = 255 - Math.min(255, Math.max(0, d))
    out[p + 3] = a
    if (a === 0) continue
    // L is premultiplied, so divide it back out. Fully opaque pixels (a=255) pass through untouched.
    const f = a === 255 ? 1 : 255 / a
    for (let c = 0; c < 3; c += 1) {
      out[p + c] = Math.min(255, Math.round(black[i + c] * f))
    }
  }

  writeFileSync(raw, out)
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      `${W}x${H}`,
      '-i',
      raw,
      '-frames:v',
      '1',
      join(outDir, `${name}.png`),
    ],
    { stdio: 'inherit' },
  )
  n += 1
  if (n % 10 === 0) console.log(`${n}/${Object.keys(pairs).length}`)
}

rmSync(work, { recursive: true, force: true })
console.log(`wrote ${n} RGBA layers to ${outDir}`)
