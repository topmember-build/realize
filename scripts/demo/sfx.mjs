// Synthesises the interaction sounds for the Realize demo and places them on the timeline the cut
// produced. No samples, no licences: every sound is generated here, so the track is reproducible.
//
// Run: node scripts/demo/sfx.mjs   (build.mjs runs this after the picture)
import { readFileSync, writeFileSync } from 'node:fs'

const TIMELINE = 'C:/Users/user/Documents/Default Project/realize/docs/media/out/timeline.json'
const OUT = 'C:/Users/user/Downloads/realize-demo-sfx-v1.0.14-r4.wav'

const timeline = JSON.parse(readFileSync(TIMELINE, 'utf8'))
const TOTAL = timeline.total
const SR = 48000

const L = new Float32Array(Math.ceil(TOTAL * SR) + SR)
const R = new Float32Array(Math.ceil(TOTAL * SR) + SR)

let seed = 0x2f6e2b1
const rand = () => {
  seed ^= seed << 13
  seed ^= seed >>> 17
  seed ^= seed << 5
  return ((seed >>> 0) / 4294967296) * 2 - 1
}

const clamp = (v) => Math.max(-1, Math.min(1, v))
const n = (seconds) => Math.round(seconds * SR)

// One-pole low pass, used to shape noise instead of an unfiltered hiss.
const lowpass = (cutoff) => {
  const a = Math.exp((-2 * Math.PI * cutoff) / SR)
  let z = 0
  return (x) => (z = (1 - a) * x + a * z)
}

const place = (at, buffer, pan = 0) => {
  const start = Math.round(at * SR)
  for (let i = 0; i < buffer.length; i += 1) {
    const v = buffer[i]
    if (!v) continue
    L[start + i] = clamp((L[start + i] ?? 0) + v * Math.min(1, 1 - pan))
    R[start + i] = clamp((R[start + i] ?? 0) + v * Math.min(1, 1 + pan))
  }
}

// A UI tap: a short pitched body with a tiny noise transient, so it reads as a finger, not a beep.
const tap = (freq = 1650, gain = 0.5) => {
  const len = n(0.055)
  const out = new Float32Array(len)
  const hp = lowpass(9000)
  for (let i = 0; i < len; i += 1) {
    const t = i / SR
    const body = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t / 0.009)
    const click = hp(rand()) * Math.exp(-t / 0.0016) * 0.5
    out[i] = (body * 0.8 + click) * Math.min(1, t / 0.0015) * gain
  }
  return out
}

// A soft swipe: filtered noise whose cutoff opens then closes.
const swipe = (gain = 0.18) => {
  const len = n(0.3)
  const out = new Float32Array(len)
  let z = 0
  for (let i = 0; i < len; i += 1) {
    const p = i / len
    const cutoff = 500 + 2600 * Math.sin(Math.PI * p)
    const a = Math.exp((-2 * Math.PI * cutoff) / SR)
    z = (1 - a) * rand() + a * z
    out[i] = z * Math.sin(Math.PI * p) ** 2 * gain
  }
  return out
}

// A low thump that lands on a hard cut, felt more than heard.
const thump = (gain = 0.28) => {
  const len = n(0.32)
  const out = new Float32Array(len)
  let phase = 0
  for (let i = 0; i < len; i += 1) {
    const t = i / SR
    const freq = 118 - 52 * Math.min(1, t / 0.18)
    phase += (2 * Math.PI * freq) / SR
    out[i] = Math.sin(phase) * Math.exp(-t / 0.07) * gain * Math.min(1, t / 0.004)
  }
  return out
}

// The arm gesture: two rising notes.
const arm = (gain = 0.3) => {
  const len = n(0.26)
  const out = new Float32Array(len)
  for (let i = 0; i < len; i += 1) {
    const t = i / SR
    const second = t > 0.085
    const local = second ? t - 0.085 : t
    const freq = second ? 932 : 622
    out[i] = Math.sin(2 * Math.PI * freq * local) * Math.exp(-local / 0.05) * gain * Math.min(1, local / 0.004)
  }
  return out
}

// The confirmation: a small major arpeggio, with a second harmonic so it sounds like a chime.
const success = (gain = 0.32) => {
  const len = n(1.1)
  const out = new Float32Array(len)
  for (const [index, freq] of [784, 988, 1319].entries()) {
    const at = index * 0.095
    for (let i = Math.round(at * SR); i < len; i += 1) {
      const t = i / SR - at
      const env = Math.exp(-t / 0.28) * Math.min(1, t / 0.006)
      out[i] += (Math.sin(2 * Math.PI * freq * t) + 0.22 * Math.sin(4 * Math.PI * freq * t)) * env * gain * 0.5
    }
  }
  return out
}

const voices = {
  tap: (c) => tap(c.freq ?? 1650, c.gain ?? 0.4),
  swipe: (c) => swipe(c.gain ?? 0.16),
  thump: (c) => thump(c.gain ?? 0.24),
  arm: (c) => arm(c.gain ?? 0.3),
  success: (c) => success(c.gain ?? 0.34),
}

const pans = {
  s01: 0,
  s02: 0.1,
  s03: -0.15,
  s04: 0.15,
  s05: -0.2,
  s06: 0.2,
  s07: -0.1,
  s08: 0.1,
  s09: -0.15,
  s10: 0,
  s12: 0.15,
  s13: -0.15,
  s14: 0,
}

let placed = 0
for (const scene of timeline.scenes) {
  for (const cue of scene.cues) {
    const voice = voices[cue.kind]
    if (!voice) throw new Error(`unknown cue ${cue.kind}`)
    place(scene.start + cue.at, voice(cue), pans[scene.id] ?? 0)
    placed += 1
  }
}

// Soft clip, then leave 6 dB of headroom for the voice-over and a music bed added later.
let peak = 0
for (let i = 0; i < L.length; i += 1) {
  L[i] = Math.tanh(L[i] * 1.1)
  R[i] = Math.tanh(R[i] * 1.1)
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]))
}
const scale = peak > 0 ? 0.5 / peak : 1

const frames = Math.round(TOTAL * SR)
const data = Buffer.alloc(frames * 4)
for (let i = 0; i < frames; i += 1) {
  data.writeInt16LE(Math.round(clamp(L[i] * scale) * 32767), i * 4)
  data.writeInt16LE(Math.round(clamp(R[i] * scale) * 32767), i * 4 + 2)
}

const header = Buffer.alloc(44)
header.write('RIFF', 0)
header.writeUInt32LE(36 + data.length, 4)
header.write('WAVE', 8)
header.write('fmt ', 12)
header.writeUInt32LE(16, 16)
header.writeUInt16LE(1, 20)
header.writeUInt16LE(2, 22)
header.writeUInt32LE(SR, 24)
header.writeUInt32LE(SR * 4, 28)
header.writeUInt16LE(4, 32)
header.writeUInt16LE(16, 34)
header.write('data', 36)
header.writeUInt32LE(data.length, 40)

writeFileSync(OUT, Buffer.concat([header, data]))
console.log(`${OUT}  ${TOTAL.toFixed(2)}s  ${placed} cues  peak -6.0 dBFS`)
