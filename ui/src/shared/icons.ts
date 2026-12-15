/**
 * App icons by role. The UI only ever asks for a role (and a look, light or dark), so replacing the icon set
 * means changing this file.
 *
 * WestPlay's own icons (public/icons/westplay), each in a light and a dark look: drawn in the logo's style, and
 * for the music services their companies' own marks, from their official files (on their own background in the
 * light look, on WestPlay's dark card in the dark look).
 *
 * Each also has an `android` look: Android Auto's compact, high-contrast launcher variant, preserving each app's
 * recognizable mark and colors. Custom icon sets provide Light and Dark looks; Android Auto uses these built-ins.
 */
export type IconLook = 'light' | 'dark' | 'android'

export type CabinPresentation = 'carplay' | 'android-auto'
export type IconPreference = 'auto' | IconLook

/** The icon look for the selected cabin presentation and icon preference. */
export function appIconLook(
  cabin: CabinPresentation,
  preference: IconPreference,
  appearance: 'light' | 'dark',
): IconLook {
  if (cabin === 'android-auto') return 'android'
  return preference === 'auto' ? appearance : preference
}

export type AppIconRole =
  | 'maps'
  | 'music'
  | 'radio'
  | 'spotify'
  | 'podcasts'
  | 'messages'
  | 'phone'
  | 'whatsapp'
  | 'settings'
  | 'weather'
  | 'youtube'
  | 'youtubeMusic'
  | 'diagnostics'
  | 'driver'
  | 'notifications'

/** Each role's files' name. */
const FILES: Record<AppIconRole, string> = {
  maps: 'maps',
  music: 'music',
  radio: 'radio',
  spotify: 'spotify',
  podcasts: 'podcasts',
  messages: 'messages',
  phone: 'phone',
  whatsapp: 'whatsapp',
  settings: 'settings',
  weather: 'weather',
  youtube: 'youtube',
  youtubeMusic: 'youtube-music',
  diagnostics: 'diagnostics',
  driver: 'driver',
  notifications: 'notifications',
}

/** WestPlay's own icon for `role`: for a light or a dark screen, or as Android Auto draws it. */
export function appIcon(role: AppIconRole, look: IconLook = 'light'): string {
  return `/icons/westplay/${FILES[role]}.${look}.svg`
}
