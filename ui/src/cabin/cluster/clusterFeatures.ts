import type { ClusterTripMode } from '../state/store'

/** Above a walking-speed crawl, the cluster's road presentation takes over. Telemetry speed is m/s. */
export const CLUSTER_MOVING_SPEED = 1.4

const TRIP_VIEW_INDEX: Record<Exclude<ClusterTripMode, 'rotate'>, number> = {
  distance: 0,
  average: 1,
  time: 2,
  odometer: 3,
}

/** The trip reading to show for a pinned choice, or the current rotation position. */
export function tripViewIndex(mode: ClusterTripMode, rotatingIndex: number): number {
  if (mode !== 'rotate') {
    const pinnedIndex = TRIP_VIEW_INDEX[mode]
    return typeof pinnedIndex === 'number' ? pinnedIndex : 0
  }
  return ((Math.trunc(rotatingIndex) % 4) + 4) % 4
}

/** Milliseconds for each rotation interval, defaulting corrupt saved values to the standard pace. */
export function tripRotationMilliseconds(interval: number): number {
  return (interval === 3 ? 3 : interval === 6 ? 6 : 4) * 1000
}

/** Automatic layout is active only with live, unpaused movement; missing telemetry never hides the parked view. */
export function clusterMovingFocusActive(
  enabled: boolean,
  telemetry: { speed: number; paused: boolean } | null,
): boolean {
  return enabled && telemetry !== null && !telemetry.paused && Math.abs(telemetry.speed) > CLUSTER_MOVING_SPEED
}

/** Routine notification content waits for a stop; alarms can still interrupt the drive. */
export function phoneNoticeAllowed(speed: number, paused: boolean, urgent: boolean): boolean {
  return urgent || paused || (Number.isFinite(speed) && Math.abs(speed) <= CLUSTER_MOVING_SPEED)
}

/** A cautious shift cue based on the truck's displayed gear, engine RPM, and forward road speed. */
export function shiftCueOf(gear: number, rpm: number, speed: number): 'up' | 'down' | null {
  if (!Number.isFinite(gear) || !Number.isFinite(rpm) || !Number.isFinite(speed) || gear < 1 || speed < 7) return null
  if (rpm >= 1950 && rpm <= 2300) return 'up'
  if (gear > 1 && rpm >= 500 && rpm <= 900 && speed >= 12) return 'down'
  return null
}

export interface ClusterAlertCandidate {
  tone: 'warn' | 'alarm'
}

/** Keep all alarms ahead of lower-priority warnings, cycling only within the highest active tone. */
export function clusterAlertQueue<T extends ClusterAlertCandidate>(alerts: readonly T[]): T[] {
  const alarms = alerts.filter((alert) => alert.tone === 'alarm')
  return alarms.length > 0 ? alarms : [...alerts]
}

export function queuedClusterAlert<T extends ClusterAlertCandidate>(alerts: readonly T[], index: number): T | null {
  const queue = clusterAlertQueue(alerts)
  if (queue.length === 0) return null
  const at = ((Math.trunc(index) % queue.length) + queue.length) % queue.length
  return queue[at]
}