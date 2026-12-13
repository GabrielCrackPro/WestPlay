import type { Appearance } from '../state/appearance'
import { accentOf, type AccentId } from '../../shared/accent'

/**
 * The route follows the app accent; only its weight is independently configurable in Settings › Maps.
 */
export type MapRouteWeight = 'thin' | 'standard' | 'bold'
export const MAP_ROUTE_WEIGHTS: readonly MapRouteWeight[] = ['thin', 'standard', 'bold']

function shade(hex: string, factor: number): string {
  const channels = hex.match(/[0-9a-f]{2}/gi)
  if (!channels || channels.length !== 3) throw new Error(`Invalid accent color: ${hex}`)
  return `#${channels.map((channel) => Math.round(parseInt(channel, 16) * factor).toString(16).padStart(2, '0')).join('')}`
}

/** A route fill and darker casing derived from the selected app accent for the current appearance. */
export function routeColors(
  appearance: Appearance,
  accent: AccentId,
): { fill: string; casing: string } {
  const fill = appearance === 'light' ? accentOf(accent).lightSignal : accentOf(accent).signal
  return { fill, casing: shade(fill, 0.58) }
}

/**
 * The app accent for route-related marks away from the map, using the higher-contrast variant in light appearance.
 */
export function routeAccent(appearance: Appearance, accent: AccentId): string {
  return routeColors(appearance, accent).fill
}

/** The truck's marker on the live map (Settings › Maps), and its size. */
export type MapMarker = 'arrow' | 'dot' | 'truck'
export const MAP_MARKERS: readonly MapMarker[] = ['arrow', 'dot', 'truck']

export type MapMarkerSize = 'small' | 'medium' | 'large'
export const MAP_MARKER_SIZES: readonly MapMarkerSize[] = ['small', 'medium', 'large']

/** How the map's pins are drawn (Settings › Maps): filled badges, or an outline in the place's own colour. */
export type MapPinStyle = 'filled' | 'outlined'
export const MAP_PIN_STYLES: readonly MapPinStyle[] = ['filled', 'outlined']

/** The hours the map may dim from (Settings › Maps): dark by eight in the evening unless the player says
 * otherwise. */
export const MAP_NIGHT_STARTS: readonly number[] = [18, 19, 20, 21, 22]

/** How far around the truck the map's traffic is drawn when no route is driven, metres (`0`: only on a route).
 * In single player that traffic is estimated (maps/estimatedTraffic.ts): the game tells nothing of its AI
 * traffic. */
export const MAP_TRAFFIC_AROUND: readonly number[] = [0, 1000, 3000, 5000, 10000]

/** Vector-map treatments supported by the game data (Settings › Maps). */
export type MapStyle = 'standard' | 'highContrast' | 'muted' | 'nightNavigation' | 'minimal'
export const MAP_STYLES: readonly MapStyle[] = ['standard', 'highContrast', 'muted', 'nightNavigation', 'minimal']

/** How much wider or narrower the line is than standard. */
export const ROUTE_WEIGHT_SCALE: Record<MapRouteWeight, number> = { thin: 0.68, standard: 1, bold: 1.45 }
