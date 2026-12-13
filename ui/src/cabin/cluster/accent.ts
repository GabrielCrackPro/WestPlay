import type { Appearance } from '../state/appearance'
import { type AccentId } from '../../shared/accent'
import { routeAccent } from '../maps/routeLook'

/**
 * The cluster's accent (Settings › Instrument Cluster): the app accent, cabin theme accent, or neutral panel ink.
 */
export type ClusterAccent = 'app' | 'cabin' | 'neutral'

export const CLUSTER_ACCENTS: readonly ClusterAccent[] = ['app', 'cabin', 'neutral']

/** Neutral is ink on the light panel and near-white on the dark one. */
const NEUTRAL: Record<Appearance, string> = {
  dark: '#e6ebee',
  light: '#26313a',
}

/** The accent the panel draws now. */
export function clusterAccent(
  choice: ClusterAccent,
  appearance: Appearance,
  accent: AccentId,
  cabin: string,
): string {
  if (choice === 'app') return routeAccent(appearance, accent)
  if (choice === 'cabin') {
    return appearance === 'light' ? `color-mix(in srgb, ${cabin} 78%, #12202c)` : cabin
  }
  return NEUTRAL[appearance]
}
