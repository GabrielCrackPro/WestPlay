import type { IconStyle } from '../shared/customize'
import { type AccentId } from '../shared/accent'
import { call, on } from './bridge'
import { useCallback, useEffect, useState } from 'react'

export { ACCENTS, accentOf, type Accent, type AccentId } from '../shared/accent'

/** A driver profile: keeps its own settings snapshot. */
export interface DriverProfile {
  id: string
  name: string
  /** A profile picture as a data URL; empty when none is set. */
  picture?: string
  /** Cabin settings snapshot, saved on profile switch. */
  settingsSnapshot?: Record<string, unknown>
}

/** The player's settings. Mirrors `westplay_host::settings::Settings`; the app owns and saves them. */
export interface Settings {
  interaction: {
    /** The key that uses the screen. */
    key: KeyCode
    /** Held while using the screen, or pressed once to start and again to stop. */
    mode: InteractionMode
    /** Cursor speed multiplier, `SENSITIVITY.min`..`SENSITIVITY.max`. */
    sensitivity: number
  }
  /** What Cabin Play does from the game, by the player's keys. */
  keybinds: Record<KeybindId, Binding>
  /** The cabin's voice assistant, the chord that starts it, and whether the wake phrase listens. */
  voice: {
    enabled: boolean
    hotkey: VoiceHotkey
    /** Kept so a companion save doesn't turn the cabin's wake phrase off. */
    wake: boolean
  }
  screen: {
    truckStrip: TruckStrip
  }
  /** The cabin's own session between launches (the Screen page's switch). */
  cabin: {
    /** Whether the screen and app the player was in come back at the next launch; off, the Dashboard every time. */
    resume: boolean
    /** Driver profiles: each keeps its own settings. */
    profiles: DriverProfile[]
    /** The active profile's id. */
    currentProfileId: string
  }
  /** The app-wide primary accent, selected in Cabin Settings › Appearance. */
  companion: {
    accent: AccentId
  }
  /** How the screen looks (Customize): a wallpaper's id and one of the player's icon sets, by name; `null`:
   * none chosen (the cab's default wallpaper, Cabin Play's own icons). */
  look: {
    wallpaper: string | null
    iconSet: string | null
    /** Light or dark icons, or as the screen is. */
    iconStyle: IconStyle
  }
  /** The graphics card the screen is drawn on: one the player chose (an `Adapter`'s id), or `null`:
   * Cabin Play picks (the game's). */
  graphics: {
    gpu: string | null
  }
}

/** Mirrors `westplay_host::settings::TruckStrip`: the truck's own strip beside Cabin Play, kept or not. */
export type TruckStrip = 'auto' | 'off'

/** Mirrors `westplay_host::settings::KeyCode`: a key of the keyboard or a button of the mouse, as Windows
 * numbers it (its virtual-key code: 0x05 the mouse's back button, 0x31 the 1 key, 0xA4 Left Alt). */
export type KeyCode = number

/** The keys the onboarding offers to hold (its keycaps), by the names their words have. */
export type KeyPreset = 'leftAlt' | 'rightCtrl' | 'mouseBack' | 'mouseForward'

export const KEY_PRESETS: Record<KeyPreset, KeyCode> = {
  leftAlt: 0xa4,
  rightCtrl: 0xa3,
  mouseBack: 0x05,
  mouseForward: 0x06,
}

/** The key Cabin Play starts with: Left Alt. */
export const DEFAULT_KEY = KEY_PRESETS.leftAlt

/** Mirrors `westplay_host::settings::InteractionMode`. */
export type InteractionMode = 'hold' | 'toggle'

/** Mirrors `westplay_host::settings::Keybinds`: the playing music's volume up and down, and play/pause. */
export type KeybindId = 'volumeUp' | 'volumeDown' | 'playPause'

/** In a row as their default keys are (1, 2, 3), as on a stereo: volume down, play/pause, volume up. */
export const KEYBIND_IDS: KeybindId[] = ['volumeDown', 'playPause', 'volumeUp']

/** Mirrors `westplay_host::settings::Binding`: a key, pressed alone or while using the screen (holding its
 * key, or toggled on). */
export interface Binding {
  key: KeyCode
  withInteractionKey: boolean
}

/** Mirrors `westplay_host::settings::VoiceHotkey`: a key, with Ctrl, Shift or Alt held around it. */
export interface VoiceHotkey {
  key: KeyCode
  ctrl: boolean
  shift: boolean
  alt: boolean
}

/** Mirrors `westplay_host::settings::Sensitivity` (the app corrects anything outside it). */
export const SENSITIVITY = { min: 0.5, max: 3, step: 0.1 }

export interface SettingsState {
  /** `null` until loaded. */
  settings: Settings | null
  /** Saves new settings; the app applies them at once. */
  update(settings: Settings): Promise<void>
  /** Why the last save failed, if it did. */
  error: string | null
}

/** The current settings, kept in step with every change (from this window or another). */
export function useSettings(): SettingsState {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    call<Settings>('get_settings').then((loaded) => active && setSettings(loaded))
    const stop = on<Settings>('settings-changed', setSettings)
    return () => {
      active = false
      stop()
    }
  }, [])

  const update = useCallback(async (next: Settings) => {
    setSettings(next)
    try {
      setSettings(await call<Settings>('update_settings', { settings: next }))
      setError(null)
    } catch (e) {
      setError(String(e))
      setSettings(await call<Settings>('get_settings'))
    }
  }, [])

  return { settings, update, error }
}
