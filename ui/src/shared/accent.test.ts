import { describe, expect, it } from 'vitest'
import { ACCENTS, accentOf, DEFAULT_ACCENT, isAccentId } from './accent'

function luminance(hex: string): number {
  const channels = [0, 2, 4].map((offset) => parseInt(hex.slice(offset + 1, offset + 3), 16) / 255)
  const [red, green, blue] = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

describe('global accents', () => {
  it('resolves known colors and falls back to Ember for older settings', () => {
    expect(accentOf('mint').signal).toBe('#5ee0a0')
    expect(accentOf(undefined).id).toBe(DEFAULT_ACCENT)
  })

  it('accepts only known accent identifiers from the host', () => {
    expect(isAccentId('gold')).toBe(true)
    expect(isAccentId('ultraviolet')).toBe(false)
    expect(isAccentId(null)).toBe(false)
  })

  it('keeps every light-appearance accent at WCAG AA contrast against white', () => {
    for (const accent of ACCENTS) {
      const light = luminance(accent.lightSignal)
      const contrast = (1 + 0.05) / (light + 0.05)
      expect(contrast, accent.id).toBeGreaterThanOrEqual(4.5)
    }
  })
})
