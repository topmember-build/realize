// Draws the phone's body: a rounded bezel, the mask that rounds the screen inside it, and a soft
// shadow. Without these the recording ends in a straight sliced row and reads as a crop, not a phone.
//
// Everything is computed here (no image library) and encoded with ffmpeg, so the frame is identical
// on every machine and the repo carries no binaries.
//
// Run: node scripts/demo/phoneframe.mjs docs/media/out
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SCREEN_W = 757
const SCREEN_H = 1600
const BEZEL = 8
const RADIUS = 46

const outDir = process.argv[2] ?? 'docs/media/out'

// Coverage of a rounded rectangle at pixel centres, with a one-pixel soft edge.
const rounded = (w, h, r, x, y) => {
  const dx = Math.max(r - x, x - (w - 1 - r), 0)
  const dy = Math.max(r - y, y - (h - 1 - r), 0)
  const d = Math.hypot(dx, dy)
  return Math.min(1, Math.max(0, r - d + 0.5))
}

const write = (name, w, h, pixels) => {
  const work = mkdtempSync(join(tmpdir(), 'phone-'))
  const raw = join(work, 'f.raw')
  writeFileSync(raw, pixels)
  execFileSync(
    'ffmpeg',
    [
      '-nostdin',
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      `${w}x${h}`,
      '-i',
      raw,
      '-frames:v',
      '1',
      join(outDir, name),
    ],
    { stdio: 'inherit' },
  )
  rmSync(work, { recursive: true, force: true })
  console.log(`wrote ${join(outDir, name)}  ${w}x${h}`)
}

const targets = ['phone-mask.png', 'phone-bezel.png', 'phone-shadow.png', 'phone-fade.png'].map((f) => join(outDir, f))
if (targets.every((f) => existsSync(f))) {
  console.log('phone frame already built')
  process.exit(0)
}

// 1. Mask for the screen: opaque inside the rounded rectangle, transparent outside.
{
  const w = SCREEN_W
  const h = SCREEN_H
  const px = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = rounded(w, h, RADIUS, x, y)
      const p = (y * w + x) * 4
      px[p] = 255
      px[p + 1] = 255
      px[p + 2] = 255
      px[p + 3] = Math.round(a * 255)
    }
  }
  write('phone-mask.png', w, h, px)
}

// 2. The bezel itself, 8 px wider on every side, with a faint rim light on the outer edge so the
//    phone separates from a dark backdrop.
{
  const w = SCREEN_W + BEZEL * 2
  const h = SCREEN_H + BEZEL * 2
  const px = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = rounded(w, h, RADIUS + BEZEL, x, y)
      if (a === 0) continue
      // Rim: the outermost ~1.2 px of the body is lighter, the rest is near-black glass.
      const inner = rounded(w - 2.4, h - 2.4, RADIUS + BEZEL - 1.2, x - 1.2, y - 1.2)
      const rim = Math.min(1, Math.max(0, 1 - inner))
      const p = (y * w + x) * 4
      px[p] = Math.round(11 + 34 * rim)
      px[p + 1] = Math.round(16 + 40 * rim)
      px[p + 2] = Math.round(15 + 37 * rim)
      px[p + 3] = Math.round(a * 255)
    }
  }
  write('phone-bezel.png', w, h, px)
}

// 4. A fade to the app's own background over the last 64 px of the screen. The recording stops
//    mid-row; dissolving that row into the glass reads as the bottom of the screen instead of a cut.
{
  const w = SCREEN_W
  const h = 64
  const px = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    const t = y / (h - 1)
    const a = Math.round(t * t * (3 - 2 * t) * 255)
    for (let x = 0; x < w; x += 1) {
      const p = (y * w + x) * 4
      px[p] = 11
      px[p + 1] = 16
      px[p + 2] = 15
      px[p + 3] = a
    }
  }
  write('phone-fade.png', w, h, px)
}

// 3. Shadow: the same silhouette, three box-blur passes and about half strength, dropped 16 px.
{
  const w = SCREEN_W + BEZEL * 2
  const h = SCREEN_H + BEZEL * 2
  const src = new Float32Array(w * h)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) src[y * w + x] = rounded(w, h, RADIUS + BEZEL, x, y)
  }
  const blur = (input, radius) => {
    const tmp = new Float32Array(w * h)
    const out = new Float32Array(w * h)
    const norm = 1 / (radius * 2 + 1)
    for (let y = 0; y < h; y += 1) {
      let sum = 0
      for (let x = -radius; x <= radius; x += 1) sum += input[y * w + Math.min(w - 1, Math.max(0, x))]
      for (let x = 0; x < w; x += 1) {
        tmp[y * w + x] = sum * norm
        sum += input[y * w + Math.min(w - 1, x + radius + 1)] - input[y * w + Math.max(0, x - radius)]
      }
    }
    for (let x = 0; x < w; x += 1) {
      let sum = 0
      for (let y = -radius; y <= radius; y += 1) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]
      for (let y = 0; y < h; y += 1) {
        out[y * w + x] = sum * norm
        sum += tmp[Math.min(h - 1, y + radius + 1) * w + x] - tmp[Math.max(0, y - radius) * w + x]
      }
    }
    return out
  }
  let field = blur(blur(src, 14), 10)
  const px = Buffer.alloc(w * h * 4)
  for (let i = 0; i < w * h; i += 1) {
    const p = i * 4
    px[p] = 0
    px[p + 1] = 0
    px[p + 2] = 0
    px[p + 3] = Math.round(Math.min(1, field[i] * 0.62) * 255)
  }
  write('phone-shadow.png', w, h, px)
}
