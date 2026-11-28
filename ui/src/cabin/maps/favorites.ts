import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { distanceTo, type Destination, type DestinationKind } from './places'

const MAX_FAVORITES = 24
const MAX_NAME_LENGTH = 48
const MATCH_WITHIN_METRES = 500
const fallbackValues = new Map<string, string>()
const fallbackStorage = {
  getItem: (key: string) => fallbackValues.get(key) ?? null,
  setItem: (key: string, value: string) => void fallbackValues.set(key, value),
  removeItem: (key: string) => void fallbackValues.delete(key),
}
const KINDS: readonly DestinationKind[] = [
  'fuel',
  'service',
  'garage',
  'dealer',
  'company',
  'parking',
  'hotel',
  'recruitment',
  'weigh',
  'ferry',
  'train',
  'city',
]

export interface SavedDestination {
  name: string
  place: Destination
}

export interface ResolvedFavorite extends SavedDestination {
  key: string
  /** `null` when the saved game node is not present in the active map. */
  placeOnMap: Destination | null
}

interface FavoritesState {
  favorites: SavedDestination[]
  save(place: Destination, name: string, replacingKey?: string): void
  remove(key: string): void
}

export function favoriteKey(place: Destination): string {
  return `${place.kind}:${place.node}:${place.at[0].toFixed(5)}:${place.at[1].toFixed(5)}`
}

export function favoriteForPlace(
  place: Destination,
  favorites: readonly SavedDestination[],
): SavedDestination | undefined {
  const key = favoriteKey(place)
  const exact = favorites.find((favorite) => favoriteKey(favorite.place) === key)
  if (exact) return exact

  let nearest: SavedDestination | undefined
  let shortest = MATCH_WITHIN_METRES
  for (const favorite of favorites) {
    if (favorite.place.kind !== place.kind || favorite.place.node !== place.node) continue
    const distance = distanceTo(favorite.place, place.at)
    if (distance <= shortest) {
      nearest = favorite
      shortest = distance
    }
  }
  return nearest
}

/** Local favorites are useful only when their game node still resolves on the currently loaded map. */
export function resolveFavorites(
  favorites: readonly SavedDestination[],
  places: readonly Destination[],
): ResolvedFavorite[] {
  return favorites.map((favorite) => ({
    ...favorite,
    key: favoriteKey(favorite.place),
    placeOnMap: nearestMatch(favorite.place, places),
  }))
}

function nearestMatch(saved: Destination, places: readonly Destination[]): Destination | null {
  let nearest: Destination | null = null
  let shortest = MATCH_WITHIN_METRES
  for (const place of places) {
    if (place.kind !== saved.kind || place.node !== saved.node) continue
    const distance = distanceTo(place, saved.at)
    if (distance <= shortest) {
      nearest = place
      shortest = distance
    }
  }
  return nearest
}

/** The favorites from local storage, checked before the UI uses names, coordinates, or route nodes. */
export function validFavorites(value: unknown): SavedDestination[] {
  if (!Array.isArray(value)) return []
  const found: SavedDestination[] = []
  const keys = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'object' || item === null || typeof item.name !== 'string') continue
    const record = item as { name: string; place?: unknown }
    const name = record.name.trim().slice(0, MAX_NAME_LENGTH)
    const place = validDestination(record.place)
    if (!name || !place) continue
    const key = favoriteKey(place)
    if (keys.has(key)) continue
    keys.add(key)
    found.push({ name, place })
    if (found.length === MAX_FAVORITES) break
  }
  return found
}

function validDestination(value: unknown): Destination | null {
  if (typeof value !== 'object' || value === null) return null
  const place = value as Partial<Destination>
  if (
    !KINDS.includes(place.kind as DestinationKind) ||
    typeof place.node !== 'string' ||
    !place.node.trim() ||
    !Array.isArray(place.at) ||
    place.at.length !== 2 ||
    !place.at.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate)) ||
    place.at[0] < -180 ||
    place.at[0] > 180 ||
    place.at[1] < -90 ||
    place.at[1] > 90
  ) {
    return null
  }
  return {
    kind: place.kind as DestinationKind,
    node: place.node,
    at: [place.at[0], place.at[1]],
    ...(typeof place.name === 'string' ? { name: place.name } : {}),
    ...(typeof place.localized === 'string' ? { localized: place.localized } : {}),
    ...(typeof place.city === 'string' ? { city: place.city } : {}),
    ...(typeof place.cityId === 'string' ? { cityId: place.cityId } : {}),
  }
}

export const useFavorites = create<FavoritesState>()(
  persist(
    (set) => ({
      favorites: [],
      save: (place, name, replacingKey) => {
        const label = name.trim().slice(0, MAX_NAME_LENGTH)
        if (!label) return
        const key = favoriteKey(place)
        set((state) => ({
          favorites: [
            { name: label, place },
            ...state.favorites.filter(
              (favorite) => favoriteKey(favorite.place) !== key && favoriteKey(favorite.place) !== replacingKey,
            ),
          ].slice(0, MAX_FAVORITES),
        }))
      },
      remove: (key) =>
        set((state) => ({ favorites: state.favorites.filter((favorite) => favoriteKey(favorite.place) !== key) })),
    }),
    {
      name: 'westplay.map.favorites',
      version: 1,
      storage: createJSONStorage(() => {
        try {
          return localStorage || fallbackStorage
        } catch {
          return fallbackStorage
        }
      }),
      partialize: (state) => ({ favorites: state.favorites }),
      merge: (stored, current) => ({
        ...current,
        favorites: validFavorites((stored as { favorites?: unknown })?.favorites),
      }),
    },
  ),
)
