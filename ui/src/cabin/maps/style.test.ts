import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec'
import { describe, expect, it } from 'vitest'
import type { MapData } from './mapData'
import { MAP_STYLES } from './routeLook'
import {
  groundColor,
  layoutFor,
  mapStyle,
  mapStylePreviewColors,
  PLAYER_CLUSTERS_LAYER,
  PLAYERS_SOURCE,
  routeOverrides,
} from './style'

const data: MapData = {
  tiles: 'http://localhost/map/tiles-1/{z}/{x}/{y}.pbf',
  signs: 'http://localhost/map/signs',
  minzoom: 6,
  maxzoom: 14,
  bounds: [-1, -1, 1, 1],
  centre: [0, 0],
  labels: [],
  places: null,
  countries: null,
}

describe('the map style', () => {
  it('uses an AMOLED-black ground in dark mode only', () => {
    expect(groundColor('dark')).toBe('#000000')
    expect(groundColor('light')).not.toBe('#000000')
  })

  it.each(MAP_STYLES.filter((style) => style !== 'standard'))(
    'applies the selected %s vector palette',
    (style) => {
      const standard = mapStyle('light', data)
      const selected = mapStyle('light', data, style)
      expect(selected.layers[0]).not.toEqual(standard.layers[0])
    },
  )

  it('keeps Night Navigation AMOLED-black regardless of the app appearance', () => {
    expect(groundColor('light', 'nightNavigation')).toBe('#000000')
    expect(mapStylePreviewColors('light', 'nightNavigation').ground).toBe('#000000')
  })

  it('uses the selected app accent for the route in the live map and map previews', () => {
    const style = mapStyle('light', data, 'standard', 'mint')
    const layers = new Map(style.layers.map((layer) => [layer.id, layer]))
    expect(layers.get('route')?.paint).toMatchObject({ 'line-color': '#14734e' })
    expect(layers.get('route-casing')?.paint).toMatchObject({ 'line-color': '#0c432d' })
    expect(mapStylePreviewColors('dark', 'standard', 'rose').route).toBe('#ff6f9f')
    expect(routeOverrides('dark', 'gold', 'standard')).toContainEqual(
      { layer: 'route', property: 'line-color', value: '#ffc857' },
    )
  })

  it.each([
    ['light', '#f8f9fa', '#a8d7f0', '#ffffff', '#f9d56e', '#4285f4'],
    ['dark', '#202124', '#17212b', '#3a3f45', '#536171', '#8ab4f8'],
  ] as const)(
    'uses the Android Auto %s map palette and navigation route',
    (appearance, ground, water, localRoad, majorRoad, route) => {
      const style = mapStyle(appearance, data, 'standard', 'blue', 'android-auto')
      const layers = new Map(style.layers.map((layer) => [layer.id, layer]))
      expect(layers.get('ground')?.paint).toMatchObject({ 'background-color': ground })
      expect(layers.get('route')?.paint).toMatchObject({ 'line-color': route })
      expect(mapStylePreviewColors(appearance, 'standard', 'blue', 'android-auto')).toMatchObject({
        ground,
        water,
        localRoad,
        majorRoad,
        route,
      })
    },
  )

  it('keeps CarPlay route colours configurable and uses Android Auto blue for route overrides', () => {
    expect(routeOverrides('dark', 'mint', 'standard')).toContainEqual(
      { layer: 'route', property: 'line-color', value: '#5ee0a0' },
    )
    expect(routeOverrides('dark', 'mint', 'standard', 'android-auto')).toContainEqual(
      { layer: 'route', property: 'line-color', value: '#8ab4f8' },
    )
  })

  it('hides secondary roads and raised buildings only in Minimal', () => {
    const minimal = mapStyle('light', data, 'minimal')
    const layers = new Map(minimal.layers.map((layer) => [layer.id, layer]))
    for (const id of ['building', 'road-minor-shadow', 'road-minor-casing', 'road-minor']) {
      expect(layers.get(id)?.layout?.visibility).toBe('none')
    }
    expect(layoutFor('standard').every(({ value }) => value === 'visible')).toBe(true)
    expect(layoutFor('minimal').every(({ value }) => value === 'none')).toBe(true)
  })

  it('clusters TruckersMP players into count badges and keeps individual dots at close zoom', () => {
    const style = mapStyle('dark', data)
    expect(style.sources[PLAYERS_SOURCE]).toMatchObject({
      cluster: true,
      clusterRadius: 44,
      clusterMaxZoom: 13,
      clusterMinPoints: 2,
    })
    const layers = new Map(style.layers.map((layer) => [layer.id, layer]))
    expect(layers.get(PLAYER_CLUSTERS_LAYER)).toMatchObject({
      type: 'symbol',
      filter: ['has', 'point_count'],
    })
    expect(layers.get('players')).toMatchObject({
      type: 'circle',
      filter: ['!', ['has', 'point_count']],
    })
  })

  // A style MapLibre refuses draws no map at all: the tunnels' colour wrapped round the dark map's zoom curve
  // did (a zoom curve may only be an expression's outermost), and the cab showed none (owner 2026-10-22).
  it.each(['light', 'dark'] as const)('is one MapLibre takes, in %s', (appearance) => {
    for (const theme of ['carplay', 'android-auto'] as const) {
      for (const style of MAP_STYLES) {
        expect(validateStyleMin(mapStyle(appearance, data, style, 'blue', theme)).map((error) => error.message)).toEqual(
          [],
        )
      }
    }
  })
})
