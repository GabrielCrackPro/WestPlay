import { type ComponentType, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { launchingNow } from '../state/launch'
import { type DashboardWidget, useCabin, useLive } from '../state/store'
import { useText } from '../state/text'
import { Glance } from './Glance'
import { MapView } from './MapView'
import { ReverseAssist } from './ReverseAssistPanel'
import { drivingFocusActive } from './drivingFocus'
import { reverseAssistActive } from './reverseAssist'
import { useFocusedWidgetOrder, useWidgetOrder } from './widgetState'
import {
  DestinationWidget,
  DiagnosticsWidget,
  DriverHoursWidget,
  DriverWidget,
  NowPlayingWidget,
  WeatherWidget,
} from './widgets'
import './dashboard.css'

/** Each widget, by its id: the column is drawn from an order of ids (the player's, or Auto order's). */
const WIDGETS: Record<DashboardWidget, ComponentType> = {
  nowPlaying: NowPlayingWidget,
  destination: DestinationWidget,
  driverHours: DriverHoursWidget,
  driver: DriverWidget,
  diagnostics: DiagnosticsWidget,
  weather: WeatherWidget,
}

/**
 * CarPlay-style Dashboard: the map takes most of the space (with one ETA pill), and a column of one-job
 * widgets sits on the right: turn-by-turn on top while there's a route, then the widgets in the order the
 * player set (Settings › Dashboard) or, with Auto order, the order the drive asks for — a warning first, then a
 * closing deadline. The destination and its job share one card. A reorder slides each card to its new place
 * (the widgets' transition names); with Reduce Motion, or while a screen change is animating, they just move.
 * The switch in its corner turns it over to the Overview (Glance.tsx): the same drive as one page of readings,
 * for when the driver wants the numbers without the map.
 */
export function Dashboard() {
  // The Dashboard's two screens: the map with the drive's column, and the Overview (Glance.tsx), the same drive
  // as a page of readings. The switch between them keeps the map's corner on both; Settings › Dashboard says
  // whether the Overview is offered, and whether the Dashboard opens on it.
  const overviewShown = useCabin((state) => state.overviewShown)
  const overviewDefault = useCabin((state) => state.overviewDefault)
  const drivingFocus = useCabin((state) => state.drivingFocus)
  const setDrivingFocus = useCabin((state) => state.setDrivingFocus)
  const [wanted, setWanted] = useState<'map' | 'overview'>(() => (overviewDefault ? 'overview' : 'map'))
  const focusActive = useLive((state) =>
    drivingFocusActive(drivingFocus, state.telemetry?.speed ?? 0, state.telemetry?.paused ?? true),
  )
  const reversing = useLive((state) => reverseAssistActive(state.telemetry?.displayedGear))
  const page = !reversing && !focusActive && overviewShown && wanted === 'overview' ? 'overview' : 'map'
  const text = useText()
  // No widget to show (those turned on in Settings have nothing, and no route): the map has the whole width.
  const normalOrder = useWidgetOrder()
  const focusedOrder = useFocusedWidgetOrder(normalOrder)
  const order = focusActive ? focusedOrder : normalOrder
  const anyWidget = order.length > 0
  // Mounting as an app closes into the sidebar: the widgets are the transition's, so they don't animate in. Read
  // once, at mount: a live flag would start their entrance as the transition ended (a flash of the column).
  const [animateIn] = useState(() => !launchingNow())
  const reduceMotion = useCabin((state) => state.reduceMotion)
  const [shown, setShown] = useState(order)
  useEffect(() => {
    if (shown.join('\n') === order.join('\n')) return
    if (
      reduceMotion ||
      typeof document.startViewTransition !== 'function' ||
      document.documentElement.dataset.transition
    ) {
      // No transition to run: the list follows on the next frame, so the effect only schedules the update rather than
      // setting state inside itself.
      const id = requestAnimationFrame(() => setShown(order))
      return () => cancelAnimationFrame(id)
    }
    document.startViewTransition(() => flushSync(() => setShown(order))).finished.catch(() => {})
  }, [order, shown, reduceMotion])
  return (
    <section className="screen dashboard" aria-label="Dashboard" data-page={page} data-reversing={reversing}>
      {page === 'map' ? (
        <>
          {reversing ? <ReverseAssist /> : <MapView />}
          <div className={animateIn ? 'widgets' : 'widgets no-enter'} hidden={!anyWidget}>
            {shown.map((id) => {
              const Widget = WIDGETS[id]
              return <Widget key={id} />
            })}
          </div>
        </>
      ) : (
        <Glance />
      )}
      <div className="dashboard-controls">
        <button
          type="button"
          className={`dashboard-switch dashboard-focus glass${drivingFocus ? ' on' : ''}`}
          aria-label={text.settings.drivingFocus}
          title={text.settings.drivingFocus}
          aria-pressed={drivingFocus}
          onClick={() => setDrivingFocus(!drivingFocus)}
        >
          <FocusGlyph />
        </button>
        {overviewShown && !focusActive && !reversing && (
          <button
            type="button"
            className="dashboard-switch glass"
            aria-label={page === 'map' ? text.diagnostics.overview : text.apps.maps}
            aria-pressed={page === 'overview'}
            onClick={() => setWanted(page === 'map' ? 'overview' : 'map')}
          >
            {page === 'map' ? <OverviewGlyph /> : <MapGlyph />}
            <span>{page === 'map' ? text.diagnostics.overview : text.apps.maps}</span>
          </button>
        )}
      </div>
    </section>
  )
}

/** The Overview switch's mark: the three readings' stacked bars. */
function OverviewGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M4 7h9M4 12h15M4 17h11" />
    </svg>
  )
}

/** Back to the map: a folded map. */
function MapGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
      <path d="M9 4 3.5 6.5v13L9 17l6 2.5 5.5-2.5v-13L15 6.5 9 4Z" />
      <path d="M9 4v13M15 6.5v13" />
    </svg>
  )
}

/** The wheel-and-spokes mark for driving focus. */
function FocusGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="m4.2 8.5 5.7 2.2m4.2 0 5.7-2.2M12 14.5V21" />
    </svg>
  )
}
