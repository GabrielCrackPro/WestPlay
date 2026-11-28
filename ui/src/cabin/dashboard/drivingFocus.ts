import type { DashboardWidget } from '../state/store'

/** Focus engages above a slow crawl, and releases as soon as the game is paused or the truck stops. */
const MOVING_SPEED = 0.5

export interface FocusNeeds {
  warning: boolean
  restDue: boolean
  deadlineDue: boolean
  audioControls: boolean
}

/** Whether the driver's saved preference should currently reduce the Dashboard. */
export function drivingFocusActive(enabled: boolean, speed: number, paused: boolean): boolean {
  return enabled && !paused && Math.abs(speed) > MOVING_SPEED
}

/** Keep only the Dashboard widgets that serve an immediate driving need, preserving the player's current order. */
export function focusedWidgetOrder(order: readonly DashboardWidget[], needs: FocusNeeds): DashboardWidget[] {
  return order.filter((widget) => {
    switch (widget) {
      case 'diagnostics':
        return needs.warning
      case 'driverHours':
        return needs.restDue
      case 'destination':
        return needs.deadlineDue
      case 'nowPlaying':
        return needs.audioControls
      case 'driver':
      case 'weather':
        return false
    }
  })
}
