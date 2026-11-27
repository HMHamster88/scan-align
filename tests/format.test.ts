import { describe, expect, it } from 'vitest'
import { alignedFileName, phaseLabel } from '../src/utils/format'

describe('alignedFileName', () => {
  it('keeps the full-resolution name when no percentage is given', () => {
    expect(alignedFileName('phone.stl')).toBe('phone_aligned.stl')
  })

  it('adds an integer percentage suffix', () => {
    expect(alignedFileName('phone.STL', 10)).toBe('phone_aligned_10pct.stl')
  })

  it('rounds to one decimal and omits a trailing .0', () => {
    expect(alignedFileName('phone.stl', 9.98)).toBe('phone_aligned_10pct.stl')
    expect(alignedFileName('phone.stl', 0.5)).toBe('phone_aligned_0.5pct.stl')
  })
})

describe('phaseLabel', () => {
  it('labels the simplify phases', () => {
    expect(phaseLabel('weld')).toMatch(/weld/i)
    expect(phaseLabel('simplify')).toMatch(/simplif/i)
  })
})
