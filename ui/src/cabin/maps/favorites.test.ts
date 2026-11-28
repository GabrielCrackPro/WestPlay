import { afterEach, describe, expect, it } from 'vitest'
import {
  favoriteForPlace,
  favoriteKey,
  resolveFavorites,
  useFavorites,
  validFavorites,
  type SavedDestination,
} from './favorites'
import type { Destination } from './places'

const fuel: Destination = { kind: 'fuel', node: 'A1', at: [12, 45], name: 'Fuel Stop', city: 'Milan' }
const saved: SavedDestination[] = [{ name: 'Home Fuel', place: fuel }]

afterEach(() => useFavorites.setState({ favorites: [] }))

describe('saved map favorites', () => {
  it('only resolves a saved route node when it still matches the active map', () => {
    expect(resolveFavorites(saved, [fuel])[0].placeOnMap).toEqual(fuel)
    expect(resolveFavorites(saved, [{ ...fuel, at: [15, 48] }])[0].placeOnMap).toBeNull()
    expect(resolveFavorites(saved, [{ ...fuel, node: 'B2' }])[0].placeOnMap).toBeNull()
    expect(favoriteForPlace({ ...fuel, at: [12.00002, 45] }, saved)).toEqual(saved[0])
  })

  it('keeps destinations with a shared route node distinct by their coordinates', () => {
    const second = { ...fuel, at: [12.002, 45] as [number, number], name: 'Other Fuel Stop' }
    const favorites = [
      { name: 'First', place: fuel },
      { name: 'Second', place: second },
    ]
    expect(resolveFavorites(favorites, [fuel, second]).map((favorite) => favorite.placeOnMap?.name)).toEqual([
      'Fuel Stop',
      'Other Fuel Stop',
    ])
  })

  it('validates, trims, and deduplicates entries loaded from local storage', () => {
    expect(
      validFavorites([
        { name: '  My stop  ', place: fuel },
        { name: 'Duplicate', place: fuel },
        { name: 'Invalid coordinates', place: { ...fuel, at: [Infinity, 90] } },
        { name: '   ', place: fuel },
      ]),
    ).toEqual([{ name: 'My stop', place: fuel }])
  })

  it('saves a custom name, updates the same place, and removes it by key', () => {
    useFavorites.getState().save(fuel, 'Home stop')
    const updatedPlace = { ...fuel, at: [12.00002, 45] as [number, number] }
    useFavorites.getState().save(updatedPlace, 'Depot', favoriteKey(fuel))
    expect(useFavorites.getState().favorites).toEqual([{ name: 'Depot', place: updatedPlace }])

    useFavorites.getState().remove(favoriteKey(updatedPlace))
    expect(useFavorites.getState().favorites).toEqual([])
  })
})
