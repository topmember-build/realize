/** Small, dependency-free formatters. Hermes-safe: no Intl required. */

export function usd(value: number, maximumFractionDigits = 2): string {
  // A long-tail app cannot round a sub-cent position to "$0.00": that is the
  // exact number the product exists to expose. Show useful significant digits
  // below a cent, and never print "-$0.00" for a tiny negative.
  let n = Number.isFinite(value) ? value : 0
  if (Math.abs(n) < 1e-8) n = 0
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)

  if (abs > 0 && abs < 0.01) {
    const digits = Math.min(8, Math.max(2, Math.ceil(-Math.log10(abs)) + 2))
    const body = abs.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '')
    return Number(body) === 0 ? '$0.00' : `${sign}$${body}`
  }

  const digits = abs >= 100 ? Math.min(maximumFractionDigits, 2) : maximumFractionDigits
  const [whole, fraction] = abs.toFixed(digits).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${sign}$${grouped}${fraction ? `.${fraction}` : ''}`
}

export function usdCompact(value: number): string {
  const n = Number.isFinite(value) ? value : 0
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `${n < 0 ? '-' : ''}$${(abs / 1_000_000_000).toFixed(1)}B`
  if (abs >= 1_000_000) return `${n < 0 ? '-' : ''}$${(abs / 1_000_000).toFixed(1)}M`
  if (abs >= 10_000) return `${n < 0 ? '-' : ''}$${(abs / 1_000).toFixed(0)}k`
  return usd(n, abs >= 100 ? 0 : 2)
}

/** 0.36 -> "36%" ; -0.673 -> "-67.3%" */
export function pct(value: number, digits = 0): string {
  const n = Number.isFinite(value) ? value : 0
  const text = (n * 100).toFixed(digits)
  // "-0.0%" reads like a real loss when the number rounded to zero.
  return `${Number(text) === 0 ? (0).toFixed(digits) : text}%`
}

export function pctSigned(value: number, digits = 1): string {
  const n = Number.isFinite(value) ? value : 0
  const sign = n > 0 ? '+' : ''
  return `${sign}${(n * 100).toFixed(digits)}%`
}

export function tokens(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1)}k`
  if (abs >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
  return n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')
}

export function relativeTime(iso: string): string {
  const then = new Date(iso).getTime()
  if (!Number.isFinite(then)) return 'just now'
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000))
  if (seconds < 45) return 'just now'
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`
  if (seconds < 86_400) return `${Math.round(seconds / 3600)}h ago`
  return `${Math.round(seconds / 86_400)}d ago`
}

export function shortAddress(address: string, size = 4): string {
  if (!address) return ''
  if (address.length <= size * 2 + 1) return address
  return `${address.slice(0, size)}…${address.slice(-size)}`
}
