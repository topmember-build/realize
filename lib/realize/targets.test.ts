import { describe, expect, it } from 'vitest'
import { targetFor } from './targets'

describe('targetFor', () => {
  it('turns a share of paper value into an honest dollar target', () => {
    expect(targetFor(8200, 0.25)).toBe(2050)
    expect(targetFor(8200, 0.5)).toBe(4100)
    expect(targetFor(8200, 0.75)).toBe(6150)
  })

  it('keeps cents for small positions', () => {
    expect(targetFor(3.2, 0.25)).toBe(0.8)
    expect(targetFor(0.04, 0.25)).toBe(0.01)
  })

  it('never produces a zero target that would fire immediately', () => {
    expect(targetFor(0, 0.5)).toBe(0.01)
    expect(targetFor(0.001, 0.25)).toBe(0.01)
    expect(targetFor(Number.NaN, 0.5)).toBe(0.01)
  })

  it('clamps a share outside 0..1', () => {
    expect(targetFor(100, 2)).toBe(100)
    expect(targetFor(100, -1)).toBe(0.01)
  })
})
