import type { Telemetry } from '../../shared/host'
import type { State } from '../apps/diagnostics/readings'
import type { Ahead } from './alongRoute'
import { MAP_SCALE, type DestinationKind } from './places'

/**
 * The Stops page's own reasoning (StopsPage.tsx): whether the tank reaches the destination, how serious the
 * rest clocks are, and which of the places beside the route ahead are worth offering — fuel, and the places a
 * rest can be had.
 */

/** The kinds the page lists: fuel, a truck park, a service area, a hotel. */
export const STOP_KINDS: readonly DestinationKind[] = ['fuel', 'parking', 'service', 'hotel']

/** The most stops the list offers: the nearest dozen, further than a driver plans at the wheel. */
export const MOST_STOPS = 12

/** How far the truck may move before the page works its figures out again, metres (Destinations' own step). */
export const FIGURES_STEP = 250

/** What the page reads from the truck, as plain values: a fresh array or object would never compare equal in the
 * store read (`useShallow`), and the page would redraw for ever (the cab's crash, 2026-11-04). */
export interface Figures {
  /** Where the truck was, in steps: the same string while it's in the same step. */
  at: string
  /** The tank's range, metres. */
  range: number
  /** The distance left on the game's route, metres. */
  left: number
  /** Minutes until the next rest stop, and until the mandatory break (-1: not simulated). */
  rest: number
  breakIn: number
  /** Seconds to the route end, as the game estimates them. */
  routeTimeSeconds: number
  /** The game's own low-fuel warning. */
  fuelWarning: boolean
  /** Whether the truck's readings call for a workshop stop. */
  serviceNeeded: boolean
  /** Whether a warning or severe wear makes that workshop stop urgent. */
  serviceUrgent: boolean
}

export function figuresOf(
  truck: Pick<
    Telemetry,
    | 'x'
    | 'z'
    | 'fuelRange'
    | 'navigationDistance'
    | 'navigationTime'
    | 'restStop'
    | 'mandatoryBreak'
    | 'fuelWarning'
    | 'batteryWarning'
    | 'oilPressureWarning'
    | 'brakeAirWarning'
    | 'wearEngine'
    | 'wearWheels'
    | 'wearTransmission'
    | 'wearCabin'
    | 'wearChassis'
    | 'trailerWearWheels'
    | 'trailerWearBody'
    | 'trailerWearChassis'
  >,
): Figures {
  const wear = [
    truck.wearEngine,
    truck.wearWheels,
    truck.wearTransmission,
    truck.wearCabin,
    truck.wearChassis,
    truck.trailerWearWheels,
    truck.trailerWearBody,
    truck.trailerWearChassis,
  ]
  const severeWear = wear.some((fraction) => fraction >= 0.8)
  const warning = truck.batteryWarning || truck.oilPressureWarning || truck.brakeAirWarning
  return {
    at: `${Math.round(truck.x / FIGURES_STEP)}:${Math.round(truck.z / FIGURES_STEP)}`,
    // The game reports range in kilometres, while the route and the Stops page use metres.
    range: Math.round(truck.fuelRange * 1000),
    left: Math.round(truck.navigationDistance),
    rest: truck.restStop,
    breakIn: truck.mandatoryBreak,
    routeTimeSeconds: Math.round(truck.navigationTime),
    fuelWarning: truck.fuelWarning,
    serviceNeeded: warning || wear.some((fraction) => fraction >= 0.5),
    serviceUrgent: warning || severeWear,
  }
}

/** How much room to spare counts as tight, metres: under 50 km, a filling station is worth planning for. */
const TIGHT = 50_000

/** What the tank has left over the route: its margin, and how comfortable that is. */
export interface Headroom {
  /** Metres of range beyond the distance left; negative when the range doesn't reach it. */
  margin: number
  /** `short`: it doesn't reach; `tight`: under [`TIGHT`] to spare; `spare`: comfortable. */
  state: 'spare' | 'tight' | 'short'
}

/** The range against the distance left (both metres, as the game counts them). */
export function headroomOf(range: number, left: number): Headroom {
  const margin = range - left
  return { margin, state: margin < 0 ? 'short' : margin < TIGHT ? 'tight' : 'spare' }
}

/**
 * How serious a rest clock is, in minutes until it's due: a quarter of an hour is the red mark, the hour a
 * look. A profile with the simulation off sends -1, which is nothing to watch.
 */
export function hoursState(minutes: number): State {
  if (minutes < 0) return 'ok'
  return minutes <= 15 ? 'alarm' : minutes <= 60 ? 'warn' : 'ok'
}

/** The stops worth offering along the route ahead: fuel and the resting places, nearest first, at most `most`. */
export function stopsOf(ahead: readonly Ahead[], most = MOST_STOPS): Ahead[] {
  return ahead.filter(({ place }) => STOP_KINDS.includes(place.kind)).slice(0, most)
}

export interface StopSuggestion {
  place: Ahead
  kind: 'fuel' | 'rest' | 'service'
  /** Lower values are more urgent. */
  urgency: number
}

/** Stops suggested from the game's tank range, route ETA, driver clocks and vehicle wear. */
export function suggestionsOf(ahead: readonly Ahead[], figures: Figures): StopSuggestion[] {
  const suggestions: StopSuggestion[] = []

  const fuelNeeded = figures.fuelWarning || (figures.left > 0 && figures.range - figures.left < TIGHT)
  if (fuelNeeded && figures.range > 0) {
    const fuel = ahead.find(({ place, along }) => place.kind === 'fuel' && along * MAP_SCALE <= figures.range)
    if (fuel) {
      suggestions.push({
        place: fuel,
        kind: 'fuel',
        urgency: figures.fuelWarning ? 0 : figures.range < figures.left ? 1 : 2,
      })
    }
  }

  const clocks = [figures.rest, figures.breakIn].filter((minutes) => minutes >= 0)
  const restDeadline = clocks.length > 0 ? Math.min(...clocks) : -1
  if (restDeadline >= 0 && restDeadline <= 60 && figures.left > 0 && figures.routeTimeSeconds > 0) {
    const rest = ahead.find(({ place, along }) => {
      if (!['parking', 'hotel', 'service'].includes(place.kind)) return false
      const arrivalMinutes = (figures.routeTimeSeconds * along * MAP_SCALE) / figures.left / 60
      return arrivalMinutes <= restDeadline
    })
    if (rest) {
      suggestions.push({
        place: rest,
        kind: 'rest',
        urgency: restDeadline <= 15 ? 0 : restDeadline <= 30 ? 1 : 2,
      })
    }
  }

  if (figures.serviceNeeded) {
    const service = ahead.find(({ place }) => place.kind === 'service')
    if (service) suggestions.push({ place: service, kind: 'service', urgency: figures.serviceUrgent ? 1 : 2 })
  }

  suggestions.sort((a, b) => a.urgency - b.urgency || a.place.along - b.place.along)
  const seen = new Set<string>()
  return suggestions.filter(({ place }) => {
    if (seen.has(place.place.node)) return false
    seen.add(place.place.node)
    return true
  })
}
