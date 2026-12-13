/** The app-wide accent colors, shared by the companion and the cabin screen. */
export type AccentId =
  | 'ember'
  | 'mint'
  | 'sky'
  | 'rose'
  | 'violet'
  | 'lavender'
  | 'gold'
  | 'coral'
  | 'teal'
  | 'cobalt'
  | 'orchid'
  | 'lime'
  | 'ice'
  | 'red'
  | 'yellow'
  | 'blue'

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
  lavender: {
    id: 'lavender',
    name: 'Lavender',
    signal: '#d6bcff',
    rgb: '214 188 255',
    lightSignal: '#634694',
    lightRgb: '99 70 148',
  },
  gold: {
    id: 'gold',
    name: 'Gold',
    signal: '#ffc857',
    rgb: '255 200 87',
    lightSignal: '#805600',
    lightRgb: '128 86 0',
  },
  coral: {
    id: 'coral',
    name: 'Coral',
    signal: '#ff8074',
    rgb: '255 128 116',
    lightSignal: '#b33a32',
    lightRgb: '179 58 50',
  },
  teal: {
    id: 'teal',
    name: 'Teal',
    signal: '#4bd7c3',
    rgb: '75 215 195',
    lightSignal: '#087566',
    lightRgb: '8 117 102',
  },
  cobalt: {
    id: 'cobalt',
    name: 'Cobalt',
    signal: '#7792ff',
    rgb: '119 146 255',
    lightSignal: '#3454b8',
    lightRgb: '52 84 184',
  },
  orchid: {
    id: 'orchid',
    name: 'Orchid',
    signal: '#e778e6',
    rgb: '231 120 230',
    lightSignal: '#98388f',
    lightRgb: '152 56 143',
  },
  lime: {
    id: 'lime',
    name: 'Lime',
    signal: '#c3e85c',
    rgb: '195 232 92',
    lightSignal: '#526c08',
    lightRgb: '82 108 8',
  },
  ice: {
    id: 'ice',
    name: 'Ice',
    signal: '#6edcff',
    rgb: '110 220 255',
    lightSignal: '#126681',
    lightRgb: '18 102 129',
  },
  red: {
    id: 'red',
    name: 'Red',
    signal: '#ff4d4d',
    rgb: '255 77 77',
    lightSignal: '#b00020',
    lightRgb: '176 0 32',
  },
  yellow: {
    id: 'yellow',
    name: 'Yellow',
    signal: '#ffe14d',
    rgb: '255 225 77',
    lightSignal: '#755500',
    lightRgb: '117 85 0',
  },
  blue: {
    id: 'blue',
    name: 'Blue',
    signal: '#4d7cff',
    rgb: '77 124 255',
    lightSignal: '#174ea6',
    lightRgb: '23 78 166',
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
