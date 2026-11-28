import { describe, expect, it } from 'vitest'
import { drivingFocusActive, focusedWidgetOrder } from './drivingFocus'

describe('driving focus', () => {
  it('only engages when enabled and the truck is moving in an unpaused game', () => {
    expect(drivingFocusActive(true, 2, false)).toBe(true)
    expect(drivingFocusActive(true, -2, false)).toBe(true)
    expect(drivingFocusActive(false, 20, false)).toBe(false)
    expect(drivingFocusActive(true, 0, false)).toBe(false)
    expect(drivingFocusActive(true, 20, true)).toBe(false)
  })

  it('keeps urgent warnings, due hours, near deadlines and audio controls in the saved order', () => {
    const order = ['weather', 'diagnostics', 'nowPlaying', 'driver', 'destination', 'driverHours'] as const
    expect(
      focusedWidgetOrder([...order], { warning: true, restDue: true, deadlineDue: true, audioControls: true }),
    ).toEqual(['diagnostics', 'nowPlaying', 'destination', 'driverHours'])
    expect(
      focusedWidgetOrder([...order], { warning: false, restDue: false, deadlineDue: false, audioControls: false }),
    ).toEqual([])
  })
})
