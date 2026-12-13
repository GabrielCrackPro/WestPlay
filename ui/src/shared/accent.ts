/** The app-wide accent colors, shared by the companion and the cabin screen. */
export type AccentId = 'ember' | 'mint' | 'sky' | 'rose' | 'violet' | 'gold'

export interface Accent {
  id: AccentId
  name: string
  /** Bright color for the dark companion and cabin appearance. */
  signal: string
  /** RGB channels for translucent CSS colors. */
  rgb: string
  /** Higher-contrast color for the cabin's light appearance. */
  lightSignal: string
  lightRgb: string
}

const ACCENT_BY_ID: Record<AccentId, Accent> = {
  ember: {
    id: 'ember',
    name: 'Ember',
    signal: '#ff5a1f',
    rgb: '255 90 31',
    lightSignal: '#b9380b',
    lightRgb: '185 56 11',
  },
  mint: {
    id: 'mint',
    name: 'Mint',
    signal: '#5ee0a0',
    rgb: '94 224 160',
    lightSignal: '#14734e',
    lightRgb: '20 115 78',
  },
  sky: {
    id: 'sky',
    name: 'Sky',
    signal: '#62b0ff',
    rgb: '98 176 255',
    lightSignal: '#145e9e',
    lightRgb: '20 94 158',
  },
  rose: {
    id: 'rose',
    name: 'Rose',
    signal: '#ff6f9f',
    rgb: '255 111 159',
    lightSignal: '#b72b5c',
    lightRgb: '183 43 92',
  },
  violet: {
    id: 'violet',
    name: 'Violet',
    signal: '#b28cff',
    rgb: '178 140 255',
    lightSignal: '#6941a5',
    lightRgb: '105 65 165',
  },
  gold: {
    id: 'gold',
    name: 'Gold',
    signal: '#ffc857',
    rgb: '255 200 87',
    lightSignal: '#805600',
    lightRgb: '128 86 0',
  },
}

export const ACCENTS = Object.values(ACCENT_BY_ID)
export const DEFAULT_ACCENT: AccentId = 'ember'

/** Whether a value from the host is one of the known accent identifiers. */
export function isAccentId(value: unknown): value is AccentId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ACCENT_BY_ID, value)
}

/** An accent by id, or the default for an older host. */
export function accentOf(id: AccentId | undefined): Accent {
  return (id ? ACCENT_BY_ID[id] : undefined) ?? ACCENT_BY_ID[DEFAULT_ACCENT]
}
