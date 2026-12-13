import { describe, expect, it } from 'vitest'
import { clusterAccent } from './accent'

describe('cluster accent', () => {
  it('can follow the cabin accent chosen in Appearance settings', () => {
    expect(clusterAccent('cabin', 'dark', 'sky', '#d08770')).toBe('#d08770')
    expect(clusterAccent('cabin', 'light', 'sky', '#d08770')).toBe('color-mix(in srgb, #d08770 78%, #12202c)')
  })

  it('follows the selected app accent on both cluster themes', () => {
    expect(clusterAccent('app', 'dark', 'mint', '#d08770')).toBe('#5ee0a0')
    expect(clusterAccent('app', 'light', 'mint', '#d08770')).toBe('#14734e')
  })
})
