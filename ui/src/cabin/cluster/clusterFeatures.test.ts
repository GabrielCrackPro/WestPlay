import { describe, expect, it } from 'vitest'
import {
  CLUSTER_MOVING_SPEED,
  clusterMovingFocusActive,
  phoneNoticeAllowed,
  queuedClusterAlert,
  shiftCueOf,
  tripRotationMilliseconds,
  tripViewIndex,
} from './clusterFeatures'

describe('cluster trip display', () => {
  it('pins each requested reading and wraps the rotating index safely', () => {
    expect(tripViewIndex('distance', 2)).toBe(0)
    expect(tripViewIndex('average', 2)).toBe(1)
    expect(tripViewIndex('time', 2)).toBe(2)
    expect(tripViewIndex('odometer', 2)).toBe(3)
    expect(tripViewIndex('rotate', 5)).toBe(1)
    expect(tripViewIndex('rotate', -1)).toBe(3)
    expect(tripViewIndex('invalid' as never, 2)).toBe(0)
    expect(tripRotationMilliseconds(3)).toBe(3000)
    expect(tripRotationMilliseconds(4)).toBe(4000)
    expect(tripRotationMilliseconds(6)).toBe(6000)
    expect(tripRotationMilliseconds(5)).toBe(4000)
  })
})

describe('moving cluster presentation and notice timing', () => {
  it('only focuses the dial while enabled, unpaused telemetry is beyond a slow crawl', () => {
    expect(clusterMovingFocusActive(true, { speed: CLUSTER_MOVING_SPEED + 0.1, paused: false })).toBe(true)
    expect(clusterMovingFocusActive(true, { speed: -4, paused: false })).toBe(true)
    expect(clusterMovingFocusActive(false, { speed: 20, paused: false })).toBe(false)
    expect(clusterMovingFocusActive(true, { speed: 0, paused: false })).toBe(false)
    expect(clusterMovingFocusActive(true, { speed: 20, paused: true })).toBe(false)
    expect(clusterMovingFocusActive(true, null)).toBe(false)
  })

  it('defers ordinary phone content while moving but lets urgent notices through', () => {
    expect(phoneNoticeAllowed(0, false, false)).toBe(true)
    expect(phoneNoticeAllowed(18, false, false)).toBe(false)
    expect(phoneNoticeAllowed(18, true, false)).toBe(true)
    expect(phoneNoticeAllowed(18, false, true)).toBe(true)
    expect(phoneNoticeAllowed(Number.NaN, false, false)).toBe(false)
  })
})

describe('shift coach', () => {
  it('suggests a shift only in a usable forward gear and a conservative RPM window', () => {
    expect(shiftCueOf(4, 2000, 15)).toBe('up')
    expect(shiftCueOf(4, 800, 14)).toBe('down')
    expect(shiftCueOf(1, 800, 14)).toBeNull()
    expect(shiftCueOf(0, 2200, 15)).toBeNull()
    expect(shiftCueOf(4, 2000, -15)).toBeNull()
    expect(shiftCueOf(4, 2400, 15)).toBeNull()
    expect(shiftCueOf(4, 800, 10)).toBeNull()
  })
})

describe('cluster alert queue', () => {
  it('rotates alarms first and does not let lower-priority warnings preempt them', () => {
    const alerts = [
      { key: 'rest', tone: 'warn' as const },
      { key: 'fuel', tone: 'alarm' as const },
      { key: 'air', tone: 'alarm' as const },
    ]
    expect(queuedClusterAlert(alerts, 0)?.key).toBe('fuel')
    expect(queuedClusterAlert(alerts, 1)?.key).toBe('air')
    expect(queuedClusterAlert(alerts, 2)?.key).toBe('fuel')
    expect(queuedClusterAlert([{ key: 'rest', tone: 'warn' }], 8)?.key).toBe('rest')
    expect(queuedClusterAlert([], 0)).toBeNull()
  })
})