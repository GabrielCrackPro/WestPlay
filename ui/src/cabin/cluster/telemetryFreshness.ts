import type { Telemetry } from '../../shared/host'

export const TELEMETRY_STALE_AFTER_MS = 1200

export type TelemetryFreshness = 'live' | 'stale' | 'unavailable' | 'invalid'

/** Whether the cluster's primary readings have a valid value and a recent host update. */
export function telemetryFreshnessOf(
  telemetry: Telemetry | null,
  receivedAt: number | null,
  now: number,
): TelemetryFreshness {
  if (telemetry === null) return 'unavailable'
  if (![telemetry.speed, telemetry.engineRpm, telemetry.displayedGear, telemetry.fuel].every(Number.isFinite)) {
    return 'invalid'
  }
  if (receivedAt === null) return 'unavailable'
  if (!Number.isFinite(receivedAt) || !Number.isFinite(now) || now < receivedAt) return 'invalid'
  return now - receivedAt >= TELEMETRY_STALE_AFTER_MS ? 'stale' : 'live'
}