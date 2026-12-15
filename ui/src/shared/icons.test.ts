import { describe, expect, it } from 'vitest'
import { APP_IDS, APPS } from '../cabin/state/apps'
import { type AppIconRole, appIcon, appIconLook } from './icons'

// The icon files there are (public/icons/westplay), as Vite sees them.
const FILES = Object.keys(import.meta.glob('../../public/icons/westplay/*.svg')).map((path) =>
  path.replace('../../public', ''),
)

describe('appIcon', () => {
  it('gives every registered app WestPlay’s icon in each look, and each file is there', () => {
    for (const app of APP_IDS) {
      const role: AppIconRole = APPS[app].icon
      for (const look of ['light', 'dark', 'android'] as const) {
        expect(FILES).toContain(appIcon(role, look))
      }
    }
    expect(appIcon('youtubeMusic', 'dark')).toBe('/icons/westplay/youtube-music.dark.svg')
  })
})

describe('appIconLook', () => {
  it('uses Android Auto app icons whenever the Android Auto cabin style is selected', () => {
    for (const appearance of ['light', 'dark'] as const) {
      for (const preference of ['auto', 'light', 'dark', 'android'] as const) {
        expect(appIconLook('android-auto', preference, appearance)).toBe('android')
      }
    }
  })

  it('keeps CarPlay icons on the selected icon preference', () => {
    expect(appIconLook('carplay', 'auto', 'dark')).toBe('dark')
    expect(appIconLook('carplay', 'light', 'dark')).toBe('light')
    expect(appIconLook('carplay', 'android', 'dark')).toBe('android')
  })
})
