// Generates the launcher icon, adaptive layers, splash mark and favicon.
//
//   node scripts/make-icons.mjs
//
// The template shipped a light-blue mark on a white field, which is the wrong
// palette for a dark app and reads as "template" from the home screen. The mark
// here is the product's claim: three bars of the same value, each one shorter,
// because the last one is what you can actually sell.
//
// Everything is drawn from numbers so the icon can be changed and re-checked
// rather than replaced with an opaque binary someone has to trust.
import { PNG } from 'pngjs'
import { writeFileSync } from 'node:fs'

const TEAL = [94, 234, 212]
const DARK = [7, 8, 11]
const SS = 4 // supersamples per axis, for antialiased edges

function canvas(size, rgb) {
  const png = new PNG({ width: size, height: size })
  for (let i = 0; i < size * size; i += 1) {
    const o = i * 4
    png.data[o] = rgb ? rgb[0] : 0
    png.data[o + 1] = rgb ? rgb[1] : 0
    png.data[o + 2] = rgb ? rgb[2] : 0
    png.data[o + 3] = rgb ? 255 : 0
  }
  return png
}

/** Pill coverage at (px, py), supersampled so the caps are smooth. */
function pillCoverage(x, y, w, h, px, py) {
  const r = w / 2
  let inside = 0
  for (let sy = 0; sy < SS; sy += 1) {
    for (let sx = 0; sx < SS; sx += 1) {
      const cx = px + (sx + 0.5) / SS
      const cy = py + (sy + 0.5) / SS
      if (cx < x || cx > x + w || cy < y || cy > y + h) continue
      // Rounded only at the ends: straight sides, semicircular caps.
      const nearestX = Math.min(Math.max(cx, x + r), x + w - r)
      const dx = cx - nearestX
      const dy = cy - (cy < y + r ? y + r : cy > y + h - r ? y + h - r : cy)
      if (dx * dx + dy * dy <= r * r) inside += 1
    }
  }
  return inside / (SS * SS)
}

function blend(png, x, y, rgb, alpha) {
  const o = (y * png.width + x) * 4
  const dstA = png.data[o + 3] / 255
  const srcA = alpha
  const outA = srcA + dstA * (1 - srcA)
  if (outA === 0) return
  for (let c = 0; c < 3; c += 1) {
    const dst = png.data[o + c]
    png.data[o + c] = Math.round((rgb[c] * srcA + dst * dstA * (1 - srcA)) / outA)
  }
  png.data[o + 3] = Math.round(outA * 255)
}

/**
 * The mark itself, in a 1.0 square: three pills, same width, descending, all
 * sitting on one baseline. `scale` shrinks it toward the centre for the safe
 * zone Android masks.
 */
function drawMark(png, { scale = 1, rgb = TEAL } = {}) {
  const size = png.width
  const barWidth = 0.15 * size * scale
  const gap = 0.065 * size * scale
  const total = barWidth * 3 + gap * 2
  const left = (size - total) / 2
  const baseline = size / 2 + 0.25 * size * scale
  const heights = [0.45, 0.29, 0.17].map((h) => h * size * scale)

  heights.forEach((h, index) => {
    const x = left + index * (barWidth + gap)
    const y = baseline - h
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const x1 = Math.ceil(x + barWidth)
    const y1 = Math.ceil(baseline)
    for (let py = y0; py < y1; py += 1) {
      for (let px = x0; px < x1; px += 1) {
        if (px < 0 || py < 0 || px >= size || py >= size) continue
        const a = pillCoverage(x, y, barWidth, h, px, py)
        if (a > 0) blend(png, px, py, rgb, a)
      }
    }
  })
}

function save(name, png) {
  const path = new URL(`../assets/images/${name}`, import.meta.url)
  writeFileSync(path, PNG.sync.write(png))
  console.log(`${name}: ${png.width}x${png.height}`)
}

// Full-bleed icon: Android masks the shape, so the mark sits large and on dark.
const icon = canvas(1024, DARK)
drawMark(icon, { scale: 1 })
save('icon.png', icon)

// Adaptive icon: the foreground is transparent and kept inside the 66% safe
// zone, so no launcher crop can cut a bar in half.
const foreground = canvas(1024)
drawMark(foreground, { scale: 0.86 })
save('android-icon-foreground.png', foreground)

// A solid background layer instead of the template's grid.
const background = canvas(1024, DARK)
save('android-icon-background.png', background)

// Monochrome layer: Android tints this itself, so it must be white.
const monochrome = canvas(1024)
drawMark(monochrome, { scale: 0.86, rgb: [255, 255, 255] })
save('android-icon-monochrome.png', monochrome)

// Splash: transparent mark on the app's own background colour.
const splash = canvas(1024)
drawMark(splash, { scale: 1 })
save('splash-icon.png', splash)

const favicon = canvas(48, DARK)
drawMark(favicon, { scale: 1 })
save('favicon.png', favicon)
