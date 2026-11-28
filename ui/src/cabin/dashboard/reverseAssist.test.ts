import { describe, expect, it } from 'vitest'
import {
  emptyReverseTrace,
  articulationWarningActive,
  reverseAxlesInView,
  reverseAssistActive,
  reverseGuideOf,
  reversePreviewActive,
  reverseSteering,
  trailerArticulationDegrees,
  reverseTracePointsInView,
  steeringPosition,
  updateReverseTrace,
} from './reverseAssist'

describe('reverseAssistActive', () => {
  it('activates for reverse gears, including multi-range reverse', () => {
    expect(reverseAssistActive(-1)).toBe(true)
    expect(reverseAssistActive(-2)).toBe(true)
  })

  it('stays off for neutral, forward gears, and missing or invalid readings', () => {
    expect(reverseAssistActive(0)).toBe(false)
    expect(reverseAssistActive(1)).toBe(false)
    expect(reverseAssistActive(undefined)).toBe(false)
    expect(reverseAssistActive(null)).toBe(false)
    expect(reverseAssistActive(Number.NaN)).toBe(false)
  })
})

describe('reverseGuideOf', () => {
  it('bends left for positive steering and right for negative steering', () => {
    const straight = reverseGuideOf(-1, 0)
    const left = reverseGuideOf(-1, 1)
    const right = reverseGuideOf(-1, -1)

    expect(left.endX).toBeLessThan(straight.endX)
    expect(right.endX).toBeGreaterThan(straight.endX)
    expect(left.startY).toBe(325)
    expect(reverseGuideOf(-1, 0).startY).toBe(325)
  })

  it('clamps extreme steering and treats non-finite steering as centered', () => {
    expect(reverseGuideOf(1, 4).endX).toBe(reverseGuideOf(1, 1).endX)
    expect(reverseGuideOf(1, Number.NaN)).toEqual(reverseGuideOf(1, 0))
    expect(reverseSteering(-4)).toBe(-1)
    expect(reverseSteering(Number.POSITIVE_INFINITY)).toBe(0)
    expect(steeringPosition(1)).toBe(2)
    expect(steeringPosition(-1)).toBe(98)
    expect(steeringPosition(0)).toBe(50)
  })

  it('only emphasizes the steering preview with fresh, unpaused reverse movement', () => {
    expect(reversePreviewActive(-1, false, true)).toBe(true)
    expect(reversePreviewActive(0, false, true)).toBe(false)
    expect(reversePreviewActive(-1, true, true)).toBe(false)
    expect(reversePreviewActive(-1, false, false)).toBe(false)
  })
})

describe('reverseAxlesInView', () => {
  it('fits configured axle spacing into truck and trailer outlines', () => {
    const wheels = [
      [-1, 0, -4],
      [1, 0, -4],
      [-1, 0, 4],
      [1, 0, 4],
    ]

    expect(reverseAxlesInView(wheels, 'truck')).toEqual([
      { y: 353, wheelX: [308, 412] },
      { y: 440, wheelX: [308, 412] },
    ])
    expect(reverseAxlesInView(wheels, 'trailer')).toEqual([
      { y: 172, wheelX: [293, 427] },
      { y: 228, wheelX: [293, 427] },
    ])
  })

  it('groups dual wheels on one axle and ignores empty configuration slots', () => {
    const dualWheels = [
      [-1, 0, -1],
      [-0.8, 0, -1.2],
      [1, 0, -1],
      [0.8, 0, -0.8],
      [0, 0, 0],
    ]
    const axles = reverseAxlesInView(dualWheels, 'truck')

    expect(axles).toHaveLength(1)
    expect(axles[0].wheelX).toHaveLength(4)
    expect(reverseAxlesInView([[0, 0, 0]], 'trailer')).toEqual([])
  })
})

describe('trailer articulation', () => {
  it('returns the shortest signed heading difference across north', () => {
    expect(trailerArticulationDegrees(0.98, 0.02)).toBeCloseTo(14.4)
    expect(trailerArticulationDegrees(0.02, 0.98)).toBeCloseTo(-14.4)
    expect(trailerArticulationDegrees(0.25, 0.25)).toBe(0)
  })

  it('warns only when enabled, in reverse, and the measured angle reaches the chosen threshold', () => {
    expect(articulationWarningActive(-1, 45, true, 45)).toBe(true)
    expect(articulationWarningActive(-2, -46, true, 45)).toBe(true)
    expect(articulationWarningActive(-1, 44, true, 45)).toBe(false)
    expect(articulationWarningActive(1, 60, true, 45)).toBe(false)
    expect(articulationWarningActive(-1, 60, false, 45)).toBe(false)
    expect(articulationWarningActive(-1, null, true, 45)).toBe(false)
    expect(articulationWarningActive(-1, Number.NaN, true, 45)).toBe(false)
  })
})

describe('reverse trace', () => {
  it('records travelled distance and heading change only while actually reversing', () => {
    const start = updateReverseTrace(emptyReverseTrace(), { x: 0, z: 0, heading: 0, speed: -1 })
    const backing = updateReverseTrace(start, { x: 0, z: -1, heading: 0.02, speed: -1 })
    const forward = updateReverseTrace(backing, { x: 0, z: -2, heading: 0.03, speed: 1 })

    expect(backing.distanceM).toBeCloseTo(1)
    expect(backing.turnDegrees).toBeCloseTo(7.2)
    expect(forward.distanceM).toBeCloseTo(1)
    expect(forward.points).toHaveLength(3)
  })

  it('keeps a separate measured trailer path and clears it when its pose is unavailable', () => {
    const start = updateReverseTrace(emptyReverseTrace(), {
      x: 0,
      z: 0,
      heading: 0,
      speed: -1,
      trailerPose: { x: 0, z: -5, heading: 0 },
    })
    const backing = updateReverseTrace(start, {
      x: 0,
      z: -1,
      heading: 0.02,
      speed: -1,
      trailerPose: { x: 0.2, z: -6, heading: 0.01 },
    })
    const unavailable = updateReverseTrace(backing, { x: 0, z: -2, heading: 0.03, speed: -1, trailerPose: null })

    expect(backing.trailerPoints).toEqual([
      { x: 0, z: -5 },
      { x: 0.2, z: -6 },
    ])
    expect(unavailable.trailerPoints).toEqual([])
    expect(unavailable.trailerLast).toBeNull()
  })

  it('plots the measured path relative to the truck heading', () => {
    const points = reverseTracePointsInView([{ x: 1, z: 1 }], { x: 0, z: 0, heading: 0 })
    const turned = reverseTracePointsInView([{ x: -1, z: 0 }], { x: 0, z: 0, heading: 0.25 })

    expect(points[0].x).toBeCloseTo(464)
    expect(points[0].y).toBeCloseTo(389)
    expect(turned[0].x).toBeCloseTo(440)
    expect(turned[0].y).toBeCloseTo(389)
  })

  it('ignores paused and invalid position samples', () => {
    const start = updateReverseTrace(emptyReverseTrace(), { x: 0, z: 0, heading: 0, speed: -1 })
    const paused = updateReverseTrace(start, { x: 1, z: 0, heading: 0, speed: -1 }, true)
    const invalid = updateReverseTrace(start, { x: Number.NaN, z: 0, heading: 0, speed: -1 })

    expect(paused).toBe(start)
    expect(invalid).toBe(start)
  })

  it('starts a fresh trace after a world-position jump', () => {
    const start = updateReverseTrace(emptyReverseTrace(), { x: 0, z: 0, heading: 0, speed: -1 })
    const backing = updateReverseTrace(start, { x: 0, z: -2, heading: 0.02, speed: -1 })
    const jumped = updateReverseTrace(backing, { x: 100, z: 100, heading: 0.5, speed: -1 })

    expect(jumped.distanceM).toBe(0)
    expect(jumped.turnDegrees).toBe(0)
    expect(jumped.points).toEqual([{ x: 100, z: 100 }])
  })
})
