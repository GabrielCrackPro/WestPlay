import { describe, expect, it } from 'vitest'
import { clusterAccent } from './accent'

describe('cluster accent', () => {
  it('can follow the cabin accent chosen in Appearance settings', () => {
    expect(clusterAccent('cabin', 'dark', 'blue', '#d08770')).toBe('#d08770')
    expect(clusterAccent('cabin', 'light', 'blue', '#d08770')).toBe('color-mix(in srgb, #d08770 78%, #12202c)')
  })

  it('keeps route and brand accents tied to their existing choices', () => {
    expect(clusterAccent('route', 'dark', 'teal', '#d08770')).toBe('#2ac3c3')
    expect(clusterAccent('play', 'dark', 'blue', '#d08770')).toBe('#5ad7c6')
  })
})
