import { describe, expect, it } from 'vitest'
import { pct, pctSigned, usd } from './format'

describe('usd', () => {
  it('keeps the familiar cents for normal amounts', () => {
    expect(usd(18535.88)).toBe('$18,535.88')
    expect(usd(0)).toBe('$0.00')
  })

  it('does not round a sub-cent position to nothing', () => {
    expect(usd(0.0042)).toBe('$0.0042')
    expect(usd(0.0000012)).toBe('$0.0000012')
  })

  it('never prints negative zero', () => {
    expect(usd(-0.000000001)).toBe('$0.00')
    expect(usd(-0)).toBe('$0.00')
  })

  it('keeps a real small loss visible', () => {
    expect(usd(-0.0042)).toBe('-$0.0042')
  })
})

describe('pct', () => {
  it('never prints negative zero after rounding', () => {
    expect(pct(-0.00001, 1)).toBe('0.0%')
    expect(pct(-0.00001, 0)).toBe('0%')
  })

  it('keeps a real loss', () => {
    expect(pct(-0.673, 1)).toBe('-67.3%')
  })
})

describe('pctSigned', () => {
  it('adds a plus only for a real positive change', () => {
    expect(pctSigned(0.125)).toBe('+12.5%')
    expect(pctSigned(-0.125)).toBe('-12.5%')
  })
})
