import type {
  DataDrivenPropertyValueSpecification,
  ExpressionSpecification,
  GeoJSONSourceSpecification,
  LayerSpecification,
  LightSpecification,
  StyleSpecification,
} from 'maplibre-gl'
import type { Appearance } from '../state/appearance'
import type { MapData } from './mapData'
import { PLACE_ICON_PREFIX, PLACE_ICON_SIZE, SHADOW_ROOM } from './placeIcons'
import { pixelsPerMetre } from './projection'
import {
  routeColors,
  type MapTheme,
  type MapRouteWeight,
  type MapStyle,
  ROUTE_WEIGHT_SCALE,
} from './routeLook'
import { DEFAULT_ACCENT, type AccentId } from '../../shared/accent'

/**
 * CarPlay's default map uses calm ground, white streets with faint casings and fast roads in a heavier grey,
 * sampled from Apple Maps. Android Auto uses a separate Google Maps-inspired hierarchy with warm major roads.
 * The selected theme supplies the GPS route colour; the game still supplies all road and land geometry.
 *
 * Data (vector tiles from crates/mapdata, area.rs), in five layers: `sea`, the whole area under
 * everything (the page draws the sea on beyond it, as the game's world lies in the sea: `beyond`); `land`
 * polygons over it (everything the sea doesn't cover); `water` polygons, painted by the game; `area` polygons with `color` (0 paved, 1 light, 2 dark, 3 green)
 * and `over`; `road` lines with `class` and `width` in metres. Labels are drawn by the page (MapLabels), in
 * WestPlay's own type.
 */

export const MAP_SOURCE = 'westplay-map'
/** The raised buildings' layer (`building` in the tiles: crates/mapdata buildings.rs). */
export const BUILDING_LAYER = 'building'
/**
 * The light on the raised buildings: MapLibre's own direction, at 0.15 of full strength. At its default (0.5)
 * the walls came out near black (#656563 under #e9eae3 roofs, measured in the cab); at 0.15 they're a few steps
 * darker than the roofs (#cdcdc7 and #babab5 under #e9e9e2), as Apple's are.
 */
const BUILDING_LIGHT: LightSpecification = {
  anchor: 'viewport',
  color: '#ffffff',
  intensity: 0.15,
  position: [1.15, 210, 30],
}
/** The zoom the buildings rise from, fully there a zoom later. */
const BUILDING_ZOOM = 15
/** The sea beyond the exported area, drawn by the page (no tiles needed for open sea all round). */
const BEYOND_SOURCE = 'westplay-beyond'
/** How far the sea beyond reaches, degrees: well past what the map shows from its widest zoom. */
const BEYOND_REACH = 20

/**
 * The sea beyond the area: a frame from `BEYOND_REACH` out to the area's `bounds`, overlapping the tiles'
 * own sea (which reaches half a grid cell further), so the two meet without a seam.
 */
function beyondArea([west, south, east, north]: [number, number, number, number]): GeoJSONSourceSpecification['data'] {
  const [w, s, e, n] = [west - BEYOND_REACH, south - BEYOND_REACH, east + BEYOND_REACH, north + BEYOND_REACH]
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      // The outer ring counter-clockwise and the hole clockwise (GeoJSON's rule, which MapLibre follows).
      coordinates: [
        [
          [w, s],
          [e, s],
          [e, n],
          [w, n],
          [w, s],
        ],
        [
          [west, south],
          [west, north],
          [east, north],
          [east, south],
          [west, south],
        ],
      ],
    },
  }
}

/** Road classes, quietest first: later ones draw on top. */
export const ROAD_CLASSES = ['rail', 'minor', 'local', 'trunk', 'motorway'] as const
export type RoadClass = (typeof ROAD_CLASSES)[number]

interface Palette {
  ground: string
  /** Sea, lakes and rivers: ground the game paints with water. */
  water: string
  /** Map area colours by the game's index. */
  areas: [string, string, string, string]
  /** The raised buildings' colour, set under the flat ones' (`areas[2]`) so that, lit by BUILDING_LIGHT, their
   * roofs show as the flat ones are (measured in the cab: lit roofs come out about 7 steps brighter). */
  buildings: string
  roads: Record<RoadClass, { fill: string; casing: string }>
  /** The roads further out, if they differ (Apple's dark map: light lines out to ROAD_NEAR_ZOOMS, dark bands
   * closer in), eased into `roads` between those zooms. */
  roadsFar?: Record<RoadClass, { fill: string; casing: string }>
  /** A soft shadow under the roads, lifting them off the ground (white roads on pale ground vanish on the
   * truck's screen without it). */
  roadShadow: string
  /** Roads in a tunnel (the tiles' `tunnel`): a faint band a shade off the ground, as Apple's, with no edge or
   * shadow (sampled from the owner's screenshot of Apple Maps, 2026-10-22). */
  tunnel: string
  /** A route offered but not picked (Directions), and its edge. */
  offered: { fill: string; casing: string }
  /** Stronger width differences for road classes, used by the color-accessible treatment. */
  roadWidthScale?: Partial<Record<Exclude<RoadClass, 'rail'>, number>>
  /** Minimal treatment hides minor roads and 3D buildings without removing navigation layers. */
  hideMinorRoads?: boolean
  hideBuildings?: boolean
}

const PALETTES: Record<Appearance, Palette> = {
  // Apple's light map (sampled from the owner's screenshots of it, 2026-10-22): cream ground, its buildings a
  // little greyer, sky-blue water, green parks; the streets white at every zoom, with no edge (a
  // sokak, a cadde, in Ankara's suburbs and its old town alike); motorways and national roads (Ankara Cd., the
  // D.750) grey. The game's paved and light map areas (a service area's car park, a filling station's
  // forecourt, a company's yard) Apple's grey for such ground (#eae9e3, by Ankara's lake), darker than the
  // white roads through them: near white, they hid those roads (a service area's slip roads, which showed
  // when paved was #d6d1c6 on #e6e2d9).
  light: {
    ground: '#f4f1eb',
    water: '#8fdaf8',
    areas: ['#eae9e3', '#eae9e3', '#e9e9e2', '#bee89c'],
    buildings: '#e2e2db',
    roads: {
      rail: { fill: '#c4c2bb', casing: '#c4c2bb' },
      minor: { fill: '#ffffff', casing: '#ebe8e2' },
      local: { fill: '#ffffff', casing: '#ebe8e2' },
      trunk: { fill: '#b3b5b9', casing: '#aeb0b4' },
      motorway: { fill: '#b3b5b9', casing: '#aeb0b4' },
    },
    // The soft shadow under the roads kept (owner 2026-10-22: white roads on the pale ground hard to see
    // without it), as it was before Apple's colours.
    roadShadow: 'rgb(50 42 25 / 0.42)',
    tunnel: '#e0dbcd',
    offered: { fill: '#b7b9bd', casing: '#8e9196' },
  },
  // AMOLED dark map: pure-black ground with restrained navy surfaces, teal parks, and roads that stay
  // legible at every zoom; the route remains the brightest navigation cue.
  dark: {
    ground: '#000000',
    water: '#07111b',
    areas: ['#090d13', '#101722', '#18232f', '#07352a'],
    buildings: '#202a35',
    roads: {
      rail: { fill: '#3b4654', casing: '#3b4654' },
      minor: { fill: '#28313c', casing: '#202832' },
      local: { fill: '#28313c', casing: '#202832' },
      trunk: { fill: '#28313c', casing: '#202832' },
      motorway: { fill: '#28313c', casing: '#202832' },
    },
    roadsFar: {
      rail: { fill: '#3b4654', casing: '#3b4654' },
      minor: { fill: '#3b4654', casing: '#111820' },
      local: { fill: '#4b5969', casing: '#111820' },
      trunk: { fill: '#59697a', casing: '#111820' },
      motorway: { fill: '#68798b', casing: '#111820' },
    },
    roadShadow: 'rgb(0 0 0 / 0)',
    tunnel: '#101923',
    offered: { fill: '#65717e', casing: '#3e4853' },
  },
}

/** Google's map-like road hierarchy: quiet neutral streets, warm major roads, clear parks and blue water. */
const ANDROID_AUTO_PALETTES: Record<Appearance, Palette> = {
  light: {
    ground: '#f8f9fa',
    water: '#a8d7f0',
    areas: ['#f8f9fa', '#f1f3f4', '#e8eaed', '#d3ead0'],
    buildings: '#e3e7e9',
    roads: {
      rail: { fill: '#b7bec4', casing: '#b7bec4' },
      minor: { fill: '#ffffff', casing: '#dadce0' },
      local: { fill: '#ffffff', casing: '#cdd2d7' },
      trunk: { fill: '#fce8b2', casing: '#e5c46b' },
      motorway: { fill: '#f9d56e', casing: '#d9ac42' },
    },
    roadShadow: 'rgb(60 64 67 / 0.16)',
    tunnel: '#e1e5e8',
    offered: { fill: '#9aa0a6', casing: '#5f6368' },
  },
  dark: {
    ground: '#202124',
    water: '#17212b',
    areas: ['#202124', '#24272c', '#292d32', '#1e3528'],
    buildings: '#30343b',
    roads: {
      rail: { fill: '#454a50', casing: '#454a50' },
      minor: { fill: '#2d3136', casing: '#24282d' },
      local: { fill: '#3a3f45', casing: '#25292f' },
      trunk: { fill: '#46515e', casing: '#252a30' },
      motorway: { fill: '#536171', casing: '#2b3138' },
    },
    roadsFar: {
      rail: { fill: '#3b4046', casing: '#3b4046' },
      minor: { fill: '#30343a', casing: '#202328' },
      local: { fill: '#3a4047', casing: '#202328' },
      trunk: { fill: '#46515e', casing: '#202328' },
      motorway: { fill: '#536171', casing: '#202328' },
    },
    roadShadow: 'rgb(0 0 0 / 0)',
    tunnel: '#1b1e22',
    offered: { fill: '#8a9098', casing: '#4b5158' },
  },
}

/** Alternative treatments use only the vector data WestPlay has; routes and place pins remain prominent. */
function paletteFor(appearance: Appearance, style: MapStyle, theme: MapTheme = 'carplay'): Palette {
  const palettes = theme === 'android-auto' ? ANDROID_AUTO_PALETTES : PALETTES
  const base = palettes[appearance]
  if (style === 'standard') return base

  if (style === 'highContrast') {
    return appearance === 'light'
      ? {
          ...base,
          ground: '#fbfaf6',
          water: '#b7e0f3',
          areas: ['#e8e9e4', '#f0f1ed', '#e4e6e1', '#dce9d5'],
          roads: {
            rail: { fill: '#647282', casing: '#647282' },
            minor: { fill: '#ffffff', casing: '#aab4bd' },
            local: { fill: '#ffffff', casing: '#65788b' },
            trunk: { fill: '#f5a15d', casing: '#a74800' },
            motorway: { fill: '#4d79a5', casing: '#203f61' },
          },
          roadWidthScale: { minor: 0.86, local: 1, trunk: 1.24, motorway: 1.48 },
          roadShadow: 'rgb(25 28 34 / 0.48)',
          tunnel: '#d8d2c7',
        }
      : {
          ...base,
          water: '#071a2a',
          areas: ['#0c1118', '#121a23', '#1b2631', '#102d27'],
          roads: {
            rail: { fill: '#8b98a6', casing: '#8b98a6' },
            minor: { fill: '#566271', casing: '#121a23' },
            local: { fill: '#8997a5', casing: '#121a23' },
            trunk: { fill: '#ffc078', casing: '#75431c' },
            motorway: { fill: '#8acbfa', casing: '#284c69' },
          },
          roadsFar: {
            rail: { fill: '#aab5bf', casing: '#aab5bf' },
            minor: { fill: '#6d7a88', casing: '#111820' },
            local: { fill: '#9aa8b5', casing: '#111820' },
            trunk: { fill: '#ffd19a', casing: '#111820' },
            motorway: { fill: '#b1e0ff', casing: '#111820' },
          },
          roadWidthScale: { minor: 0.86, local: 1, trunk: 1.24, motorway: 1.48 },
          roadShadow: 'rgb(0 0 0 / 0)',
        }
  }

  if (style === 'muted') {
    return appearance === 'light'
      ? {
          ...base,
          ground: '#f3f2ef',
          water: '#d8e0e3',
          areas: ['#e7e7e4', '#e7e7e4', '#e2e3e0', '#dce4d8'],
          buildings: '#d9dad6',
          roads: {
            rail: { fill: '#bcbdbd', casing: '#bcbdbd' },
            minor: { fill: '#ffffff', casing: '#e4e4e2' },
            local: { fill: '#ffffff', casing: '#d8d9d8' },
            trunk: { fill: '#b0b2b4', casing: '#a9abad' },
            motorway: { fill: '#a6a8aa', casing: '#9fa1a4' },
          },
          roadShadow: 'rgb(40 40 38 / 0.3)',
          tunnel: '#dedbd3',
        }
      : {
          ...base,
          water: '#080d12',
          areas: ['#080b0f', '#0b1015', '#10161b', '#0b2019'],
          buildings: '#151a20',
          roads: {
            rail: { fill: '#323941', casing: '#323941' },
            minor: { fill: '#20262d', casing: '#151a20' },
            local: { fill: '#252c34', casing: '#151a20' },
            trunk: { fill: '#2b333d', casing: '#151a20' },
            motorway: { fill: '#323b46', casing: '#151a20' },
          },
          roadsFar: {
            rail: { fill: '#343b43', casing: '#343b43' },
            minor: { fill: '#252b32', casing: '#11161b' },
            local: { fill: '#2c333b', casing: '#11161b' },
            trunk: { fill: '#343c46', casing: '#11161b' },
            motorway: { fill: '#3b444f', casing: '#11161b' },
          },
          roadShadow: 'rgb(0 0 0 / 0)',
          tunnel: '#0b1015',
        }
  }

  if (style === 'nightNavigation') {
    return {
      ...palettes.dark,
      water: '#03080d',
      areas: ['#030507', '#070b10', '#0b1016', '#06150f'],
      buildings: '#0c1117',
      roads: {
        rail: { fill: '#202a34', casing: '#202a34' },
        minor: { fill: '#1b242e', casing: '#080c11' },
        local: { fill: '#273542', casing: '#080c11' },
        trunk: { fill: '#637b8f', casing: '#111b24' },
        motorway: { fill: '#a9becd', casing: '#263744' },
      },
      roadsFar: {
        rail: { fill: '#333f4b', casing: '#333f4b' },
        minor: { fill: '#28323d', casing: '#080c11' },
        local: { fill: '#3e4f60', casing: '#080c11' },
        trunk: { fill: '#879eaf', casing: '#111b24' },
        motorway: { fill: '#d0dce5', casing: '#263744' },
      },
      roadShadow: 'rgb(0 0 0 / 0)',
      tunnel: '#05090e',
    }
  }

  return {
    ...base,
    ground: appearance === 'light' ? '#f5f4f0' : '#000000',
    water: appearance === 'light' ? '#dce4e8' : '#070b10',
    areas:
      appearance === 'light'
        ? ['#ececea', '#efefed', '#e9e9e7', '#e1e7de']
        : ['#070a0e', '#0a0e13', '#0d1218', '#0a1711'],
    buildings: appearance === 'light' ? '#e5e5e1' : '#11161b',
    roads:
      appearance === 'light'
        ? {
            rail: { fill: '#aeb4b8', casing: '#aeb4b8' },
            minor: { fill: '#ffffff', casing: '#e2e3e2' },
            local: { fill: '#ffffff', casing: '#d9dad9' },
            trunk: { fill: '#b8bbbe', casing: '#b0b3b6' },
            motorway: { fill: '#aeb2b6', casing: '#a6aaae' },
          }
        : {
            rail: { fill: '#343a42', casing: '#343a42' },
            minor: { fill: '#20252b', casing: '#15191e' },
            local: { fill: '#252b32', casing: '#15191e' },
            trunk: { fill: '#303740', casing: '#15191e' },
            motorway: { fill: '#373f48', casing: '#15191e' },
          },
    roadsFar:
      appearance === 'dark'
        ? {
            rail: { fill: '#343a42', casing: '#343a42' },
            minor: { fill: '#252b32', casing: '#11161b' },
            local: { fill: '#2c333b', casing: '#11161b' },
            trunk: { fill: '#343c46', casing: '#11161b' },
            motorway: { fill: '#3b444f', casing: '#11161b' },
          }
        : undefined,
    roadShadow: appearance === 'light' ? 'rgb(40 40 38 / 0.3)' : 'rgb(0 0 0 / 0)',
    tunnel: appearance === 'light' ? '#dedbd3' : '#0b1015',
    hideMinorRoads: true,
    hideBuildings: true,
  }
}

export function groundColor(
  appearance: Appearance,
  style: MapStyle = 'standard',
  theme: MapTheme = 'carplay',
): string {
  return paletteFor(appearance, style, theme).ground
}

export function mapStylePreviewColors(
  appearance: Appearance,
  style: MapStyle,
  accent: AccentId = DEFAULT_ACCENT,
  theme: MapTheme = 'carplay',
) {
  const palette = paletteFor(appearance, style, theme)
  const routeAppearance = style === 'nightNavigation' ? 'dark' : appearance
  return {
    ground: palette.ground,
    water: palette.water,
    localRoad: palette.roads.local.fill,
    majorRoad: palette.roads.motorway.fill,
    route: routeColors(routeAppearance, accent, theme).fill,
  }
}

type DrawnClass = Exclude<RoadClass, 'rail'>

/** Where a palette's far roads (`roadsFar`) turn into its near ones: Apple's dark map has light lines at
 * zoom 14.8 and dark bands from 16.4 (measured on the owner's screenshots by their spans). */
const ROAD_NEAR_ZOOMS = [15, 16] as const

/** A road class's fill or edge colour: the near one, eased in from the far one where the palette has it; with
 * `tunnel`, that colour in a tunnel instead. The tunnel's choice goes inside the zoom's: a zoom curve may only
 * be an expression's outermost (wrapped in the tunnel's `case`, the dark palette's style failed whole, and the
 * cab drew no map). */
function roadColor(
  palette: Palette,
  roadClass: RoadClass,
  part: 'fill' | 'casing',
  tunnel?: string,
): string | ExpressionSpecification {
  const near = palette.roads[roadClass][part]
  const far = palette.roadsFar?.[roadClass][part]
  const open = (color: string): string | ExpressionSpecification =>
    tunnel ? ['case', IN_TUNNEL, tunnel, color] : color
  if (!far || far === near) return open(near)
  return ['interpolate', ['linear'], ['zoom'], ROAD_NEAR_ZOOMS[0], open(far), ROAD_NEAR_ZOOMS[1], open(near)]
}

/**
 * Road widths on screen, in pixels at each zoom, for a typical road of each class: like Apple's, by what
 * the road is rather than its true size, so the network reads at a glance (MapLibre interpolates between
 * zooms, exponentially like the scale).
 */
const CLASS_WIDTHS: Record<DrawnClass, [zoom: number, pixels: number][]> = {
  motorway: [
    [10, 2],
    [13, 3.5],
    [15, 7],
    [16, 10],
    [17, 14],
    [18, 20],
    [20, 48],
  ],
  trunk: [
    [10, 1.5],
    [13, 3],
    [15, 6],
    [16, 8.5],
    [17, 12],
    [18, 17],
    [20, 40],
  ],
  local: [
    [10, 0.5],
    [13, 1.5],
    [15, 4.5],
    [16, 7],
    [17, 10],
    [18, 14],
    [20, 34],
  ],
  minor: [
    [10, 0.25],
    [13, 0.75],
    [15, 3],
    [16, 5],
    [17, 7.5],
    [18, 11],
    [20, 26],
  ],
}

/** The true width (m) of the typical road each class's widths are for (crates/mapdata: RoadClass::typical_width,
 * the width roads drawn far out are given). */
const TYPICAL_WIDTH: Record<DrawnClass, number> = { motorway: 16, trunk: 12, local: 8, minor: 6 }

/**
 * A road's width on screen: its class's width, made wider or narrower for its lanes (a one-lane slip
 * road is slimmer than the motorway it leaves, gently: by the square root, and junctions' many-lane
 * middles only a little wider), but never thinner than its
 * true width once zoomed right in. Plus `extra` pixels (the casing's edge).
 */
function roadWidth(
  roadClass: DrawnClass,
  extra: number | ((zoom: number) => number),
  palette: Palette,
): DataDrivenPropertyValueSpecification<number> {
  const extraAt = typeof extra === 'number' ? () => extra : extra
  const widthScale = palette.roadWidthScale?.[roadClass] ?? 1
  const lanes: ExpressionSpecification = [
    'min',
    1.2,
    ['max', 0.55, ['sqrt', ['/', ['get', 'width'], TYPICAL_WIDTH[roadClass]]]],
  ]
  const stops = CLASS_WIDTHS[roadClass].flatMap(([zoom, pixels]) => [
    zoom,
    [
      '+',
      [
        '*',
        ['max', ['*', pixels, lanes], ['*', ['get', 'width'], pixelsPerMetre(zoom)]],
        widthScale,
      ],
      extraAt(zoom),
    ] as ExpressionSpecification,
  ])
  return ['interpolate', ['exponential', 2], ['zoom'], ...stops] as ExpressionSpecification
}

/**
 * The buildings, raised to their height (a canopy as a roof over its lanes), in the colour the flat ones
 * already have, as Apple Maps does (owner 2026-10-22): the game's dark map areas. From BUILDING_ZOOM, faded
 * in over a zoom; their sides shaded by MapLibre's light. Under the route and everything above it.
 */
function buildingLayer(palette: Palette): LayerSpecification {
  return {
    id: BUILDING_LAYER,
    type: 'fill-extrusion',
    source: MAP_SOURCE,
    'source-layer': 'building',
    minzoom: BUILDING_ZOOM,
    layout: { visibility: palette.hideBuildings ? 'none' : 'visible' },
    paint: {
      'fill-extrusion-color': palette.buildings,
      'fill-extrusion-height': ['get', 'height'],
      'fill-extrusion-base': ['get', 'base'],
      'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], BUILDING_ZOOM, 0, BUILDING_ZOOM + 1, 1],
      'fill-extrusion-vertical-gradient': true,
    },
  }
}

function areaLayers(palette: Palette, over: boolean): LayerSpecification[] {
  return palette.areas.map((color, index) => ({
    id: `area-${index}${over ? '-over' : ''}`,
    type: 'fill',
    source: MAP_SOURCE,
    'source-layer': 'area',
    filter: ['all', ['==', ['get', 'color'], index], ['==', ['get', 'over'], over]],
    paint: { 'fill-color': color, 'fill-antialias': true },
  }))
}

/**
 * The levels roads are drawn on, the ground first: a stretch of road over another (a bridge) is drawn a
 * level above it, shadow, edge and all (crates/mapdata area.rs road_levels: the tiles' `level`, none on the
 * ground).
 */
export const ROAD_LEVELS = 4

/** The roads: rail lines (under every road), and each level's roads (levelLayers), the ground's first. */
function roadLayers(palette: Palette): { rail: LayerSpecification; levels: LayerSpecification[][] } {
  const roads = ROAD_CLASSES.filter((c): c is DrawnClass => c !== 'rail')
  const rail: LayerSpecification = {
    id: 'road-rail',
    type: 'line',
    source: MAP_SOURCE,
    'source-layer': 'road',
    filter: ['==', ['get', 'class'], 'rail'],
    paint: { 'line-color': palette.roads.rail.fill, 'line-width': 1.5, 'line-dasharray': [3, 2] },
  }
  const levels = Array.from({ length: ROAD_LEVELS }, (_, level) => levelLayers(palette, roads, level))
  return { rail, levels }
}

/** A road stretch in a tunnel (crates/mapdata area.rs mark_tunnels: the tiles' `tunnel`). */
const IN_TUNNEL: ExpressionSpecification = ['==', ['coalesce', ['get', 'tunnel'], false], true]

/** One level's roads: shadows, then edges (casings), then fills, each by class, quietest first. Its tunnels in
 * the palette's tunnel colour, edge and all, with no shadow, under the roads they run on from. */
function levelLayers(palette: Palette, roads: DrawnClass[], level: number): LayerSpecification[] {
  const filter = (roadClass: RoadClass): ExpressionSpecification => [
    'all',
    ['==', ['get', 'class'], roadClass],
    ['==', ['coalesce', ['get', 'level'], 0], level],
  ]
  const color = (roadClass: RoadClass, part: 'fill' | 'casing') => roadColor(palette, roadClass, part, palette.tunnel)
  const suffix = level === 0 ? '' : `-${level}`
  // A raised stretch goes on as the same road on the ground below (or the level below): its edges and
  // shadow end square where it does, under its round end, rather than ringing round across that road.
  const cap = level === 0 ? 'round' : 'butt'
  // A soft shadow under each road, a touch below it (screen down), like the lift on Apple's roads.
  const shadows: LayerSpecification[] = roads.map((roadClass) => ({
    id: `road-${roadClass}-shadow${suffix}`,
    type: 'line',
    source: MAP_SOURCE,
    'source-layer': 'road',
    filter: ['all', filter(roadClass), ['!', IN_TUNNEL]],
    layout: {
      'line-cap': cap,
      'line-join': 'round',
      ...(palette.hideMinorRoads && roadClass === 'minor' ? { visibility: 'none' as const } : {}),
    },
    paint: {
      'line-color': palette.roadShadow,
      // Barely there zoomed out (a whole network of shadows turns to smudge), full from street level.
      'line-width': roadWidth(roadClass, (zoom) => Math.min(7, Math.max(0, (zoom - 11) * 1.75)), palette),
      'line-blur': ['interpolate', ['linear'], ['zoom'], 11, 0.5, 15, 5],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0, 12, 1],
      'line-translate': [0, 2],
      'line-translate-anchor': 'viewport',
    },
  }))
  // All of a level's casings below all its fills, so road pieces (and junction segments) join without seams.
  const casings: LayerSpecification[] = roads.map((roadClass) => ({
    id: `road-${roadClass}-casing${suffix}`,
    type: 'line',
    source: MAP_SOURCE,
    'source-layer': 'road',
    filter: filter(roadClass),
    layout: {
      'line-cap': cap,
      'line-join': 'round',
      'line-sort-key': ['case', IN_TUNNEL, 0, 1],
      ...(palette.hideMinorRoads && roadClass === 'minor' ? { visibility: 'none' as const } : {}),
    },
    paint: { 'line-color': color(roadClass, 'casing'), 'line-width': roadWidth(roadClass, 2, palette) },
  }))
  const fills: LayerSpecification[] = roads.map((roadClass) => ({
    id: `road-${roadClass}${suffix}`,
    type: 'line',
    source: MAP_SOURCE,
    'source-layer': 'road',
    filter: filter(roadClass),
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
      'line-sort-key': ['case', IN_TUNNEL, 0, 1],
      ...(palette.hideMinorRoads && roadClass === 'minor' ? { visibility: 'none' as const } : {}),
    },
    paint: { 'line-color': color(roadClass, 'fill'), 'line-width': roadWidth(roadClass, 0, palette) },
  }))
  return [...shadows, ...casings, ...fills]
}

/**
 * Places (placeIcons.ts), from street level, companies a step closer (there are many), ferry ports, train
 * terminals and border crossings from much further out (few, and routes run through them): upright to the screen whatever
 * the tilt, the badge on the place and its name beside it, none over another (ports and terminals win, then
 * garages, dealers, services, recruitment agencies, hotels, border crossings and toll gates, weigh
 * stations, companies, fuel, resting places), their size
 * easing in as the map comes closer. Where a name has no room, the place keeps its badge, as on Apple's
 * map: the named places are placed first (the upper layer), then the bare badges of the rest where they
 * fit (a place already shown named has its own badge in the way).
 */
function placeLayers(): LayerSpecification[] {
  return [placeLayer('places-badges', placeImage([], false)), placeLayer('places', placeImage([], true))]
}

/**
 * A place's image name (placeIcons.ts placeIconName), named or bare: a garage in one of `ownedGarages`'s
 * cities is the player's, any other is for sale (its tiles' `sale_name`: what one for sale is called).
 */
function placeImage(ownedGarages: string[], named: boolean): ExpressionSpecification {
  const owned: ExpressionSpecification = [
    'all',
    ['==', ['get', 'kind'], 'garage'],
    ['in', ['coalesce', ['get', 'city'], ''], ['literal', ownedGarages]],
  ]
  const forSale: ExpressionSpecification = ['all', ['==', ['get', 'kind'], 'garage'], ['!', owned]]
  const kind: ExpressionSpecification = ['case', forSale, 'garage-sale', ['get', 'kind']]
  const name: ExpressionSpecification = ['case', forSale, ['get', 'sale_name'], ['get', 'name']]
  return ['concat', PLACE_ICON_PREFIX, kind, named ? ['case', ['to-boolean', name], ['concat', '|', name], ''] : '']
}

/** The place layers' images for the garages the player owns, to apply to a live map as they change. */
export function placeImagesFor(ownedGarages: string[]): { layer: string; value: ExpressionSpecification }[] {
  return [
    { layer: 'places-badges', value: placeImage(ownedGarages, false) },
    { layer: 'places', value: placeImage(ownedGarages, true) },
  ]
}

/** A layer of place icons: `image`, their images' names (placeIcons.ts placeIconName). */
function placeLayer(id: string, image: ExpressionSpecification): LayerSpecification {
  return {
    id,
    type: 'symbol',
    source: MAP_SOURCE,
    'source-layer': 'place',
    minzoom: TRANSIT_MIN_ZOOM,
    filter: placeKindFilter(),
    layout: {
      'icon-image': image,
      // The badge on the place, its name to the right.
      'icon-anchor': 'left',
      'icon-offset': [-(SHADOW_ROOM + PLACE_ICON_SIZE / 2), 0],
      'icon-size': ['interpolate', ['linear'], ['zoom'], TRANSIT_MIN_ZOOM, 0.7, PLACE_MIN_ZOOM, 0.8, 15, 1],
      'icon-padding': 6,
      'icon-pitch-alignment': 'viewport',
      'icon-rotation-alignment': 'viewport',
      'symbol-sort-key': [
        'match',
        ['get', 'kind'],
        ['ferry', 'train'],
        0,
        'garage',
        1,
        'dealer',
        2,
        'service',
        3,
        ['recruitment', 'hotel', 'border', 'toll'],
        4,
        'weigh',
        5,
        'company',
        6,
        'parking',
        8,
        7,
      ],
    },
  }
}

/** The GPS route (route.ts): the part of it on the span the truck is on (`head`, redrawn as the truck
 * moves) and the rest, as GeoJSON lines the live map fills in. */
export const ROUTE_SOURCE = 'westplay-route'
export const ROUTE_HEAD_SOURCE = 'westplay-route-head'
/** The routes offered before Go (Directions): lines with `picked` true for the one picked. */
export const OFFERED_SOURCE = 'westplay-offered'

/** The traffic on the route previewed (traffic.ts, TruckersMP): lines with `level` 'slow' or 'jammed'. */
export const TRAFFIC_SOURCE = 'westplay-traffic'
/** TruckersMP's other players (truckersmp.ts): points. */
export const PLAYERS_SOURCE = 'westplay-players'
/** Count badges for clustered TruckersMP players. */
export const PLAYER_CLUSTERS_LAYER = 'player-clusters'
/** The places a list offers (Destinations' Find nearby and its search, nearbyPins.ts): points, drawn as the
 * badge of their kind, over the map's own places. */
export const NEARBY_SOURCE = 'westplay-nearby'

/**
 * The traffic over the route previewed: yellow where it's slow, red where it's jammed, as Apple's. The same
 * colours in light and dark. Single player has no reading of the game's traffic, only the hour's estimate
 * (estimatedTraffic.ts): those stretches are drawn dashed and a little fainter, so an estimate never reads as
 * a reading.
 */
function trafficLayers(): LayerSpecification[] {
  const width: ExpressionSpecification = [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    ...ROUTE_WIDTHS.flatMap(([zoom, pixels]) => [zoom, pixels]),
  ]
  const layer = (id: string, estimated: boolean): LayerSpecification => ({
    id,
    type: 'line',
    source: TRAFFIC_SOURCE,
    filter: ['==', ['coalesce', ['get', 'estimated'], false], estimated] as ExpressionSpecification,
    layout: { 'line-cap': estimated ? 'butt' : 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['match', ['get', 'level'], 'jammed', '#ff3b30', '#ffcc00'],
      'line-width': width,
      ...(estimated ? { 'line-dasharray': [1.6, 1.4], 'line-opacity': 0.62 } : {}),
    },
  })
  return [layer('traffic-estimated', true), layer('traffic', false)]
}

/** Other trucks are grouped into blue count badges at city zoom; at closer zoom their individual dots show. */
function playerLayers(accent: string): LayerSpecification[] {
  return [
    {
      id: PLAYER_CLUSTERS_LAYER,
      type: 'symbol',
      source: PLAYERS_SOURCE,
      filter: ['has', 'point_count'],
      layout: {
        'icon-image': [
          'concat',
          'westplay-player-cluster-',
          ['case', ['>', ['get', 'point_count'], 99], '99+', ['to-string', ['get', 'point_count']]],
        ],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-pitch-alignment': 'viewport',
        'icon-rotation-alignment': 'viewport',
      },
    },
    {
      id: 'players',
      type: 'circle',
      source: PLAYERS_SOURCE,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 2.5, 13, 4, 16, 6, 18, 9],
        'circle-color': accent,
        'circle-opacity': 0.7,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-opacity': 0.7,
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9, 1, 16, 2],
      },
    },
  ]
}

/** The routes offered, as Apple's: the others pale, the one picked in the route's blue over them. */
function offeredLayers(palette: Palette, route: { fill: string; casing: string }): LayerSpecification[] {
  const width = (extra: number): ExpressionSpecification =>
    [
      'interpolate',
      ['exponential', 2],
      ['zoom'],
      ...ROUTE_WIDTHS.flatMap(([zoom, pixels]) => [zoom, pixels + extra]),
    ] as ExpressionSpecification
  const layer = (id: string, picked: boolean, color: string, extra: number): LayerSpecification => ({
    id,
    type: 'line',
    source: OFFERED_SOURCE,
    filter: ['==', ['get', 'picked'], picked],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width(extra) },
  })
  return [
    layer('offered-casing', false, palette.offered.casing, 4),
    layer('offered', false, palette.offered.fill, 0),
    layer('offered-picked-casing', true, route.casing, 4),
    layer('offered-picked', true, route.fill, 0),
  ]
}

/** The route's width on screen, pixels at each zoom: a little wider than a motorway, so it reads at a
 * glance over whatever road it follows. */
const ROUTE_WIDTHS: [zoom: number, pixels: number][] = [
  [9, 4],
  [13, 6],
  [15, 9],
  [16, 12],
  [17, 16],
  [18, 22],
  [20, 50],
]

/**
 * The route's paint as the player has it (Settings › Maps): its colour and weight over every route layer — the
 * route drawn, its head, each raised level's, and the route picked among those offered in Directions. Applied to
 * a live map as the player chooses, and again whenever the appearance repaints the map under it.
 */
export function routeOverrides(
  appearance: Appearance,
  accent: AccentId,
  weight: MapRouteWeight,
  theme: MapTheme = 'carplay',
): { layer: string; property: string; value: unknown }[] {
  const colors = routeColors(appearance, accent, theme)
  const scale = ROUTE_WEIGHT_SCALE[weight]
  const width = (extra: number): ExpressionSpecification =>
    [
      'interpolate',
      ['exponential', 2],
      ['zoom'],
      ...ROUTE_WIDTHS.flatMap(([zoom, pixels]) => [zoom, pixels * scale + extra]),
    ] as ExpressionSpecification
  const out: { layer: string; property: string; value: unknown }[] = []
  for (let level = 0; level < ROAD_LEVELS; level++) {
    const suffix = level === 0 ? '' : `-${level}`
    out.push(
      { layer: `route-casing${suffix}`, property: 'line-color', value: colors.casing },
      { layer: `route-head-casing${suffix}`, property: 'line-color', value: colors.casing },
      { layer: `route${suffix}`, property: 'line-color', value: colors.fill },
      { layer: `route-head${suffix}`, property: 'line-color', value: colors.fill },
      { layer: `route-casing${suffix}`, property: 'line-width', value: width(4) },
      { layer: `route-head-casing${suffix}`, property: 'line-width', value: width(4) },
      { layer: `route${suffix}`, property: 'line-width', value: width(0) },
      { layer: `route-head${suffix}`, property: 'line-width', value: width(0) },
    )
  }
  // The route picked among those offered (Directions) wears the same colour as the one driven.
  out.push(
    { layer: 'offered-picked-casing', property: 'line-color', value: colors.casing },
    { layer: 'offered-picked', property: 'line-color', value: colors.fill },
    { layer: 'offered-picked-casing', property: 'line-width', value: width(4) },
    { layer: 'offered-picked', property: 'line-width', value: width(0) },
    { layer: 'players', property: 'circle-color', value: colors.fill },
  )
  return out
}

/**
 * The route over the roads in Apple's blue, with a darker edge, under the road numbers and the places: the
 * part of it on each level (route.ts routeLevels: its sources' `level`, none on the ground) over that
 * level's roads, so it passes under a bridge over the road it's on, and over the road beneath when it's on
 * the bridge. Both edges below both fills, so the head and the rest join without a seam.
 */
function routeLayers(route: { fill: string; casing: string }, level: number): LayerSpecification[] {
  const width = (extra: number): ExpressionSpecification =>
    [
      'interpolate',
      ['exponential', 2],
      ['zoom'],
      ...ROUTE_WIDTHS.flatMap(([zoom, pixels]) => [zoom, pixels + extra]),
    ] as ExpressionSpecification
  // On a raised level, its edges end square where it comes down to the level below, under its round end
  // (as the roads': levelLayers).
  const edgeCap = level === 0 ? 'round' : 'butt'
  const layer = (id: string, source: string, color: string, extra: number): LayerSpecification => ({
    id: level === 0 ? id : `${id}-${level}`,
    type: 'line',
    source,
    filter: ['==', ['coalesce', ['get', 'level'], 0], level],
    layout: { 'line-cap': extra > 0 ? edgeCap : 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width(extra) },
  })
  return [
    layer('route-casing', ROUTE_SOURCE, route.casing, 4),
    layer('route-head-casing', ROUTE_HEAD_SOURCE, route.casing, 4),
    layer('route', ROUTE_SOURCE, route.fill, 0),
    layer('route-head', ROUTE_HEAD_SOURCE, route.fill, 0),
  ]
}

/** No route yet. */
const NO_LINE: GeoJSONSourceSpecification['data'] = { type: 'FeatureCollection', features: [] }

/** The sprite of road number signs, and the zoom they show from (the tiles have them a step earlier,
 * crates/mapdata area.rs SIGN_ZOOM). */
const SIGN_SPRITE = 'signs'
const SIGN_MIN_ZOOM = 10

/**
 * The pins of a list of places (nearbyPins.ts): their kind's badge, at the place, over the map's own places so
 * a result is found among them. Upright to the screen whatever the tilt, the first of the list drawn last.
 */
function nearbyLayers(): LayerSpecification[] {
  return [
    {
      id: 'nearby-pin',
      type: 'symbol',
      source: NEARBY_SOURCE,
      layout: {
        'icon-image': ['concat', PLACE_ICON_PREFIX, ['get', 'kind']],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.75, 14, 1],
        'icon-padding': 4,
        'icon-pitch-alignment': 'viewport',
        'icon-rotation-alignment': 'viewport',
        'symbol-sort-key': ['get', 'rank'],
      },
    },
  ]
}

/**
 * Road numbers where the game shows them, as the game's own signs (each country's own: Germany's blue A,
 * France's red, the green E roads): upright to the screen whatever the tilt, growing a little as the map
 * comes closer, under the places (which win where they'd meet) and never over one another.
 */
function signLayer(): LayerSpecification {
  return {
    id: 'road-signs',
    type: 'symbol',
    source: MAP_SOURCE,
    'source-layer': 'sign',
    minzoom: SIGN_MIN_ZOOM,
    layout: {
      'icon-image': ['concat', `${SIGN_SPRITE}:`, ['get', 'sign']],
      'icon-size': ['interpolate', ['linear'], ['zoom'], SIGN_MIN_ZOOM, 0.9, 15, 1.25],
      'icon-padding': 3,
      'icon-pitch-alignment': 'viewport',
      'icon-rotation-alignment': 'viewport',
    },
  }
}

/**
 * The places a layer draws at all, by kind and zoom: what the map has always drawn. The player's own pin types
 * (Settings › Maps) are left out of it, over this.
 */
export function placeKindFilter(): ExpressionSpecification {
  return [
    'match',
    ['get', 'kind'],
    ['ferry', 'train', 'border'],
    true,
    'company',
    ['>=', ['zoom'], COMPANY_MIN_ZOOM],
    ['>=', ['zoom'], PLACE_MIN_ZOOM],
  ]
}

/** The zoom places show from (the tiles have them a little earlier, crates/mapdata area.rs PLACE_ZOOM and
 * TRANSIT_ZOOM). */
const PLACE_MIN_ZOOM = 12
const COMPANY_MIN_ZOOM = 13
const TRANSIT_MIN_ZOOM = 10

/** The map's style, drawing `data`'s tiles (`null`: no source, for reading paint properties alone). */
export function mapStyle(
  appearance: Appearance,
  data: MapData | null,
  style: MapStyle = 'standard',
  accent: AccentId = DEFAULT_ACCENT,
  theme: MapTheme = 'carplay',
): StyleSpecification {
  const palette = paletteFor(appearance, style, theme)
  const routeAppearance = style === 'nightNavigation' ? 'dark' : appearance
  const route = routeColors(routeAppearance, accent, theme)
  const roads = roadLayers(palette)
  const [ground, ...raised] = roads.levels
  return {
    version: 8,
    transition: TRANSITION,
    light: BUILDING_LIGHT,
    // The game's own road number signs (crates/mapdata signs.rs), as `signs:<name>` images.
    ...(data?.signs ? { sprite: [{ id: SIGN_SPRITE, url: data.signs }] } : {}),
    sources: data
      ? {
          [MAP_SOURCE]: {
            type: 'vector',
            tiles: [data.tiles],
            minzoom: data.minzoom,
            maxzoom: data.maxzoom,
            bounds: data.bounds,
          },
          [BEYOND_SOURCE]: { type: 'geojson', data: beyondArea(data.bounds) },
          [ROUTE_SOURCE]: { type: 'geojson', data: NO_LINE },
          [ROUTE_HEAD_SOURCE]: { type: 'geojson', data: NO_LINE },
          [OFFERED_SOURCE]: { type: 'geojson', data: NO_LINE },
          [TRAFFIC_SOURCE]: { type: 'geojson', data: NO_LINE },
          [PLAYERS_SOURCE]: {
            type: 'geojson',
            data: NO_LINE,
            cluster: true,
            clusterRadius: 44,
            clusterMaxZoom: 13,
            clusterMinPoints: 2,
          },
          [NEARBY_SOURCE]: { type: 'geojson', data: NO_LINE },
        }
      : {},
    layers: [
      // Plain ground where nothing has loaded yet (not sea: a tile still on its way isn't open water).
      { id: 'ground', type: 'background', paint: { 'background-color': palette.ground } },
      { id: 'beyond', type: 'fill', source: BEYOND_SOURCE, paint: { 'fill-color': palette.water } },
      {
        id: 'sea',
        type: 'fill',
        source: MAP_SOURCE,
        'source-layer': 'sea',
        paint: { 'fill-color': palette.water, 'fill-antialias': false },
      },
      {
        id: 'land',
        type: 'fill',
        source: MAP_SOURCE,
        'source-layer': 'land',
        paint: { 'fill-color': palette.ground, 'fill-antialias': true },
      },
      {
        id: 'water',
        type: 'fill',
        source: MAP_SOURCE,
        'source-layer': 'water',
        paint: { 'fill-color': palette.water, 'fill-antialias': true },
      },
      ...areaLayers(palette, false),
      roads.rail,
      ...ground,
      ...areaLayers(palette, true),
      buildingLayer(palette),
      ...routeLayers(route, 0),
      // Each raised level's roads over everything on the levels below, and the route on them over those.
      ...raised.flatMap((level, index) => [...level, ...routeLayers(route, index + 1)]),
      ...(data ? [...offeredLayers(palette, route), ...trafficLayers(), ...playerLayers(route.fill)] : []),
      signLayer(),
      ...placeLayers(),
      ...(data ? nearbyLayers() : []),
    ],
  }
}

/** Every paint property of the style for `appearance`, to restyle a live map (at once, see TRANSITION). */
export function paintFor(
  appearance: Appearance,
  style: MapStyle = 'standard',
  accent: AccentId = DEFAULT_ACCENT,
  theme: MapTheme = 'carplay',
): { layer: string; property: string; value: unknown }[] {
  // With the layers only a map with its data has (the routes offered, traffic, players), too: they'd keep
  // the appearance the map was made in otherwise (owner 2026-10-21: the other routes offered stayed dark
  // in light mode).
  const palette = paletteFor(appearance, style, theme)
  const layers = [
    ...mapStyle(appearance, null, style, accent, theme).layers,
    ...offeredLayers(palette, routeColors(appearance, accent, theme)),
    ...trafficLayers(),
    ...playerLayers(routeColors(style === 'nightNavigation' ? 'dark' : appearance, accent, theme).fill),
  ]
  return layers.flatMap((layer) =>
    Object.entries(('paint' in layer ? layer.paint : undefined) ?? {}).map(([property, value]) => ({
      layer: layer.id,
      property,
      value,
    })),
  )
}

/** Paint changes (light ↔ dark) are instant: the whole screen crossfades as the appearance changes, the map
 * with it (state/launch.ts). */
/** Layout changes that cannot be handled by paint alone when the selected treatment changes on a live map. */
export function layoutFor(style: MapStyle): { layer: string; property: 'visibility'; value: 'visible' | 'none' }[] {
  const visibility = style === 'minimal' ? 'none' : 'visible'
  const changes: { layer: string; property: 'visibility'; value: 'visible' | 'none' }[] = [
    { layer: BUILDING_LAYER, property: 'visibility', value: visibility },
  ]
  for (let level = 0; level < ROAD_LEVELS; level++) {
    const suffix = level === 0 ? '' : `-${level}`
    for (const layer of [`road-minor-shadow${suffix}`, `road-minor-casing${suffix}`, `road-minor${suffix}`]) {
      changes.push({ layer, property: 'visibility', value: visibility })
    }
  }
  return changes
}

export const TRANSITION = { duration: 0, delay: 0 }
