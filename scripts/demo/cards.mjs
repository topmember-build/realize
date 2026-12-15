// Captures every card in cards.html, twice per reveal unit, and turns the pairs into RGBA layers.
//
// Run: node scripts/demo/cards.mjs            # all cards, writes docs/media/out
//      node scripts/demo/cards.mjs 7          # one card, for a fast look
//
// For each card the page is opened once per state and screenshotted by Chrome:
//
//   ?card=N&only=plate&bg=black   the background plate
//   ?card=N&only=unit&u=i&bg=black / &bg=white    unit i over black and over white
//
// layers.mjs then solves alpha from the two captures per pixel (see its header), so hairlines,
// dim captions and glyph edges keep the transparency the design specified. Nothing here draws
// text: cards.html is the single source of truth for every card, and build.mjs consumes the PNGs.
//
// Requires Chrome (any recent version). Six cards take about two minutes; the browser is launched
// once per capture, which is slower than driving a debugger but has no extra dependency.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = resolve(import.meta.dirname, '../..')
const PAGE = join(ROOT, 'scripts/demo/cards.html')
const OUT = join(ROOT, 'docs/media/out')
const W = 1080
const H = 1920

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  join(process.env.LOCALAPPDATA ?? '', 'Google/Chrome/Application/chrome.exe'),
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p))
if (!CHROME) throw new Error('no Chrome or Edge found; install one or set the path here')

const work = mkdtempSync(join(tmpdir(), 'realize-cards-'))
const profile = join(work, 'profile')
mkdirSync(OUT, { recursive: true })

const url = (query) => `${pathToFileURL(PAGE).href}?${query}`

function chrome(args, capture) {
  const argv = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    `--user-data-dir=${profile}`,
    `--window-size=${W},${H}`,
    ...args,
  ]
  try {
    return execFileSync(CHROME, argv, { encoding: capture ? 'buffer' : 'utf8', maxBuffer: 32 * 1024 * 1024 })
  } catch (error) {
    // Chrome exits non-zero on some successful screenshot runs on Windows; only a missing file matters.
    if (capture) return Buffer.alloc(0)
    throw error
  }
}

function shot(query, file) {
  chrome([`--screenshot=${file}`, url(query)], true)
  if (!existsSync(file)) throw new Error(`no screenshot for ${query}`)
  const size = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file],
    { encoding: 'utf8' },
  ).trim()
  if (size !== `${W},${H}`) throw new Error(`${query} came back ${size}, expected ${W},${H}`)
}

const unitsOf = (card) => {
  const dom = chrome([`--dump-dom`, url(`card=${card}`)], false)
  const match = /units=(\d+)/.exec(dom)
  if (!match) throw new Error(`card ${card}: page did not report its unit count`)
  return Number(match[1])
}

// The deck is whatever cards.html contains; asking for a card past the end reports units=0.
const all = []
const counts = new Map()
for (let n = 1; n <= 16; n += 1) {
  const count = unitsOf(n)
  if (!count) break
  all.push(n)
  counts.set(n, count)
}

const cards = process.argv[2] ? [Number(process.argv[2])] : all
for (const card of cards) if (!counts.has(card)) throw new Error(`cards.html has no card ${card}`)

console.log(`chrome: ${CHROME}`)
console.log(`cards: ${cards.join(', ')}`)

const pairs = {}
for (const card of cards) {
  const count = counts.get(card)
  const plate = join(work, `plate${card}.png`)
  shot(`card=${card}&only=plate&bg=black`, plate)
  execFileSync('ffmpeg', [
    '-nostdin',
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    plate,
    join(OUT, `plate${card}.png`),
  ])
  for (let i = 0; i < count; i += 1) {
    const black = join(work, `c${card}-u${i}-black.png`)
    const white = join(work, `c${card}-u${i}-white.png`)
    shot(`card=${card}&only=unit&u=${i}&bg=black`, black)
    shot(`card=${card}&only=unit&u=${i}&bg=white`, white)
    pairs[`u${card}-${i}`] = { black, white }
  }
  console.log(`card ${card}: plate + ${count} units`)
}

// A card that lost units keeps its old layer files; build.mjs sorts by index and would overlay them.
for (const card of cards) {
  for (let i = counts.get(card); i < 64; i += 1) {
    const file = join(OUT, `u${card}-${i}.png`)
    if (existsSync(file)) rmSync(file, { force: true })
  }
}

const pairsFile = join(work, 'pairs.json')
writeFileSync(pairsFile, JSON.stringify(pairs, null, 2))
execFileSync('node', [join(ROOT, 'scripts/demo/layers.mjs'), pairsFile, OUT], { stdio: 'inherit' })
try {
  rmSync(work, { recursive: true, force: true })
} catch {
  // Chrome can still hold the profile open on Windows; the temp folder is disposable.
}
