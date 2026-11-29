import type { Appearance } from '../state/appearance'
import { type MapRouteColour, routeAccent } from '../maps/routeLook'

/**
 * The cluster's accent (Settings › Instrument Cluster): the colour of the lit arc, the needle's marks and the live
 * readings. The route and cabin choices follow their matching cabin settings; the fixed choices let a dash be its own
 * thing, the way a truck's instrument lighting is.
 */
export type ClusterAccent = 'route' | 'cabin' | 'play' | 'neutral'

export const CLUSTER_ACCENTS: readonly ClusterAccent[] = ['route', 'cabin', 'play', 'neutral']

/** Each fixed accent on either look: the teal Cabin Play draws itself in, and a neutral that is ink on the light
 * panel and near-white on the dark one — the panel's own type colour, for a dash with no colour on it at all. */
const FIXED: Record<Exclude<ClusterAccent, 'route' | 'cabin'>, Record<Appearance, string>> = {
  play: { dark: '#5ad7c6', light: '#067a6e' },
  neutral: { dark: '#e6ebee', light: '#26313a' },
}

/** The accent the panel draws now: `route` follows Maps, `cabin` follows Appearance, and fixed choices remain local. */
export function clusterAccent(
  choice: ClusterAccent,
  appearance: Appearance,
  route: MapRouteColour,
  cabin: string,
): string {
  if (choice === 'route') return routeAccent(appearance, route)
  if (choice === 'cabin') {
    return appearance === 'light' ? `color-mix(in srgb, ${cabin} 78%, #12202c)` : cabin
  }
  return FIXED[choice][appearance]
}
