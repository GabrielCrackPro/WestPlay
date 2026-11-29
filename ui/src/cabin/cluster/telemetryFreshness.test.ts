import { describe, expect, it } from 'vitest'
import type { Telemetry } from '../../shared/host'
import { TELEMETRY_STALE_AFTER_MS, telemetryFreshnessOf } from './telemetryFreshness'

const telemetry = {
  speed: 12,
  engineRpm: 900,
  displayedGear: 4,
  fuel: 120,
} as Telemetry

describe('cluster telemetry freshness', () => {
  it('distinguishes fresh and stale updates at the threshold', () => {
    expect(telemetryFreshnessOf(telemetry, 1000, 1000 + TELEMETRY_STALE_AFTER_MS - 1)).toBe('live')
    expect(telemetryFreshnessOf(telemetry, 1000, 1000 + TELEMETRY_STALE_AFTER_MS)).toBe('stale')
  })

  it('reports missing and invalid readings without presenting them as live', () => {
    expect(telemetryFreshnessOf(null, null, 0)).toBe('unavailable')
    expect(telemetryFreshnessOf(telemetry, null, 0)).toBe('unavailable')
    expect(telemetryFreshnessOf({ ...telemetry, speed: Number.NaN }, 1000, 1000)).toBe('invalid')
    expect(telemetryFreshnessOf(telemetry, 1001, 1000)).toBe('invalid')
  })
})