import { motion } from 'motion/react'
import { memo, useState } from 'react'
import { motionEase, seconds } from '../motion'
import { arcPath, arcSlice, pointOnArc, RPM_GAUGE, SPEED_GAUGE } from './clusterDialGeometry'
import { useLingering } from './useLingering'
import { useSmoothed } from './useSmoothed'

/**
 * The dash's curved speed and RPM gauges, with the road limit and cruise markers. It is a module of
 * its own because it keeps a clock of its own — `useSmoothed` carries the two readings towards the truck's a frame at a
 * time, and only this SVG is redrawn while they travel, where the panel around it carries on at the rate the telemetry
 * arrives.
 */

const SPEED_TICK_COUNT = 20
const RPM_TICK_COUNT = 10
/* The self-test a dash runs at power-up, as the electrics come on: the face lit to its far end, held there while the
   bezel, the scale and its numbers come up (`hold`), then falling back to the reading over `sweep`. It lands inside the
   dash's first second, since the panel is only put on the glass once the boot is over and the driver is waiting on it. */
const SWEEP_HOLD_MS = 200
const SWEEP_MS = 520

/* How long the speed limit's sign and its mark on the scale take to leave the panel once the route stops knowing a
   limit: long enough to read as a fade, short enough that the mark isn't still there on the next road. */
export const LIMIT_LEAVE_MS = 420
/* How long the cruise's mark takes to leave the face once the cruise is switched off: one fade, and a little shorter
   than the limit's — the driver has just pressed the button, so there is nothing in its going to be read. */
const CRUISE_LEAVE_MS = 320

/* The speed figure's roll: each place that changes turns like a wheel on a counter, the digit it was on stepping out
   and the one it is on stepping in, both in the direction its own number moved. Motion springs the step rather than a
   tween easing it — damped a shade under critical, so the digit decelerates into its place and settles there as a
   drum does instead of stopping dead on it. The figure is never far from where it should be: the number is the
   truck's speed, and only its arrival is softened.

   A spring is written as mass, stiffness and damping rather than a duration and an easing, so the timing is what the
   wheel does rather than a length of time it is handed: at 380 and 35 it is critically damped to within a tenth and
   comes to rest in about a quarter of a second, overshooting by well under a pixel of the twelve it travels. The fade
   is shorter than the step, so a turning wheel is solid almost as soon as it starts. The step is small on purpose: the
   figure is the reading, so the roll is a nudge against it rather than a number travelling across the face, and it
   keeps clear of the unit set under it. */
const SPEED_ROLL_STIFFNESS = 380
const SPEED_ROLL_DAMPING = 35
const SPEED_ROLL_FADE_MS = 150
const SPEED_ROLL_PX = 12

/* The RPM trace is read against a 2,500 rpm scale. */
export const RPM_MAX = 2500
/* Scania's redline begins at 2,400 rpm. */
const RPM_REDLINE = 2400 / RPM_MAX

function markerTransform(point: { x: number; y: number }, fraction: number): string {
  const angle = SPEED_GAUGE.startAngle + SPEED_GAUGE.sweepAngle * fraction - 90
  return `translate(${point.x}px, ${point.y}px) rotate(${angle}deg)`
}

/** What the dial draws, as plain numbers: a face (its top speed) and the two readings on it. */
interface ClusterDialProps {
  /** How far round the face the truck is, 0 (at rest) to 1 (the face's top speed). */
  speedShare: number
  /** The engine's share of its own scale, 0 to 1. */
  rpm: number
  /** The limit the route knows, in the face's own units (0 when there is none): marked across the speed arc. */
  limit: number
  /** The speed the cruise is holding, in the face's own units (0 when it holds none): marked on the speed arc. */
  cruise: number
  /** The face's top speed, in the driver's units: the end of the speed arc. */
  max: number
  /** Whether the RPM trace is drawn (Settings › Instrument Cluster). */
  tacho: boolean
  /** The retarder level (0 = off, up to ~8): shown as a blue segment on the RPM trace. */
  retarder: number
  /** The app's Reduce Motion setting: the face arrives at rest rather than assembling itself. */
  reduced: boolean
}

/**
 * The speed figure, rolling from one kilometre to the next the way the counter on a mechanical dash does: the places
 * that change slide one step, in the direction their own number moved, and the places that don't stay still.
 *
 * It is a row of places rather than one number so the roll is only ever as big as the change: the units wheel turns as
 * the truck climbs and the tens hold, which is what a counter looks like, where moving the whole figure a step for
 * every kilometre would shake all three digits and read as a fault. The reading itself is never eased — the figure is
 * the speed the truck is at, not a smoothed copy of it — only its arrival is.
 *
 * The figure is also the only thing on the face that changes when the road's limit changes: the sign below states the
 * limit and stays the sign it is, so the number being read taking the limit's red is the whole of it.
 */
export const SpeedFigure = memo(function SpeedFigure({
  speed,
  limit,
  reduced,
}: {
  speed: number
  /** The limit the route knows, in the face's own units, or null when it knows none. */
  limit: number | null
  /** The app's Reduce Motion setting: the figure is put in place rather than rolling into it. */
  reduced: boolean
}) {
  // The places from the right, so a new leading digit is a place of its own: a place is a wheel on the counter and
  // keeps its number as the figure grows, where keying from the left would hand "100"'s tens to "99"'s units.
  const places = String(Math.max(0, speed)).split('')
  return (
    <strong className="cluster-speed-value" data-over={limit !== null && speed > limit ? '' : undefined}>
      {places.map((place, index) => (
        <SpeedPlace key={places.length - index} digit={Number(place)} reduced={reduced} />
      ))}
    </strong>
  )
})

/** One place of the speed figure: the digit it is on, and the one it is coming from for the length of the roll. */
const SpeedPlace = memo(function SpeedPlace({ digit, reduced }: { digit: number; reduced: boolean }) {
  // The digit being replaced, held for the roll. Taken in the render that sees the new digit rather than from an
  // effect — React's own "derive state from a prop" pattern — so the browser is handed the roll as one frame and never
  // paints the old digit sitting under the new one.
  const [last, setLast] = useState(digit)
  const [roll, setRoll] = useState<{ from: number; to: number } | null>(null)
  if (last !== digit) {
    setLast(digit)
    setRoll(reduced ? null : { from: last, to: digit })
  }
  const direction = roll === null || roll.to > roll.from ? 1 : -1
  // Motion moves both digits of the roll: one spring for the step out and the step in, so the wheel is a single
  // motion rather than two, and the opacity is a short tween beside it — the fade crossing over as the step runs,
  // rather than a digit arriving out of the dark.
  const rollOn = {
    y: { type: 'spring' as const, stiffness: SPEED_ROLL_STIFFNESS, damping: SPEED_ROLL_DAMPING },
    opacity: { duration: seconds(SPEED_ROLL_FADE_MS), ease: motionEase },
  }
  return (
    <span className="cluster-speed-place">
      {roll && (
        <motion.span
          key={`from-${roll.from}`}
          initial={{ y: 0, opacity: 1 }}
          animate={{ y: -direction * SPEED_ROLL_PX, opacity: 0 }}
          transition={rollOn}
        >
          {roll.from}
        </motion.span>
      )}
      <motion.span
        key={`to-${digit}`}
        // The arriving digit comes up from below rather than from nothing: it is already two fifths read as it starts
        // to move, so a wheel turning quickly is a digit passing through, not a place blinking on the face.
        initial={roll ? { y: direction * SPEED_ROLL_PX, opacity: 0.4 } : false}
        animate={{ y: 0, opacity: 1 }}
        transition={rollOn}
        // Once the roll is over the digit it came from is gone from the panel, and the next one starts from here.
        onAnimationComplete={() => setRoll((current) => (current?.to === digit ? null : current))}
      >
        {digit}
      </motion.span>
    </span>
  )
})

/**
 * A broad curved speed gauge makes the digital speed the focal point; the road limit and cruise set point share its
 * scale, while a smaller curved RPM gauge sits below the figure and appears only when selected in Settings.
 *
 * It is a component of its own because it keeps a clock of its own: `useSmoothed` carries the two readings towards the
 * truck's a frame at a time, and only this SVG is redrawn while they travel — the panels, the route and the notices
 * carry on at the rate the telemetry actually arrives. Memoised on plain numbers, so a reading that leaves the dial
 * alone costs it nothing.
 *
 * It opens the way a dash does when the electrics come on: the speed arc lit to the far end of its scale, held while the
 * display comes up, then falling back to the reading as the boot clears (SWEEP_HOLD_MS, SWEEP_MS). The panel is put on
 * the glass when the boot is over, which is what puts that sweep where the driver can see it rather than behind the
 * splash.
 */
export const ClusterDial = memo(function ClusterDial({
  speedShare,
  rpm,
  limit,
  cruise,
  max,
  tacho,
  retarder,
  reduced,
}: ClusterDialProps) {
  // The two readings as the gauges show them: eased a frame at a time, the speed opening with the power-up sweep.
  const shownSpeed = useSmoothed(speedShare, { from: 1, hold: SWEEP_HOLD_MS, sweep: SWEEP_MS })
  const shownRpm = useSmoothed(rpm)
  // The limit's mark: the sign's own clock (LIMIT_LEAVE_MS), so the mark and the sign leave the panel together. A
  // limit past the scale's top speed has no place on this arc and so isn't marked at all.
  const mark = useLingering(limit > 0 && limit <= max ? limit : null, LIMIT_LEAVE_MS)
  // The cruise's mark, by the same rules: the speed it holds, kept for one fade after the cruise is switched off,
  // and no mark at all for a set speed past the scale's top (there is nowhere on this arc to put it).
  const cruiseMark = useLingering(cruise > 0 && cruise <= max ? cruise : null, CRUISE_LEAVE_MS)

  // The face's parts each fade in at their own moment, on the groove's own clock: the remount as the boot clears plays
  // them once per boot. Reduced motion brings the whole face up at rest.
  const marks = (delay: number, duration: number) =>
    reduced
      ? { initial: false, animate: { opacity: 1 }, transition: { duration: 0 } }
      : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration, delay, ease: motionEase } }

  const speedFraction = Math.max(0, Math.min(1, shownSpeed))
  const rpmFraction = Math.max(0, Math.min(1, shownRpm))
  const limitFraction = mark.value === null ? 0 : mark.value / max
  const cruiseFraction = cruiseMark.value === null ? 0 : cruiseMark.value / max
  const limitPoint = pointOnArc(SPEED_GAUGE, limitFraction)
  const cruisePoint = pointOnArc(SPEED_GAUGE, cruiseFraction)
  const speedStart = pointOnArc(SPEED_GAUGE, 0, 89)
  const speedEnd = pointOnArc(SPEED_GAUGE, 1, 89)
  const speedOverLimit = mark.value !== null && speedFraction > limitFraction

  return (
    <svg className="cluster-dial-ring" viewBox="0 0 360 150" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <g className="cluster-dial-ticks cluster-speed-ticks">
        {Array.from({ length: SPEED_TICK_COUNT + 1 }, (_, index) => {
          const major = index % 5 === 0
          const fraction = index / SPEED_TICK_COUNT
          const inner = pointOnArc(SPEED_GAUGE, fraction, major ? 69 : 73)
          const outer = pointOnArc(SPEED_GAUGE, fraction, major ? 88 : 83)
          return (
            <line
              key={index}
              className={major ? 'cluster-dial-tick-major' : undefined}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
            />
          )
        })}
      </g>
      <motion.path className="cluster-dial-track" d={arcPath(SPEED_GAUGE)} {...marks(0.04, 0.3)} />
      <motion.path
        className="cluster-dial-fill"
        d={arcPath(arcSlice(SPEED_GAUGE, 0, speedFraction))}
        style={{ strokeLinecap: speedFraction > 0 ? 'round' : 'butt' }}
        {...marks(0.06, 0.3)}
      />
      {speedOverLimit && (
        <path
          className="cluster-dial-speed-over-limit"
          d={arcPath(arcSlice(SPEED_GAUGE, limitFraction, speedFraction))}
        />
      )}
      <text className="cluster-dial-scale-label" x={speedStart.x} y={speedStart.y} textAnchor="end">
        0
      </text>
      <text className="cluster-dial-scale-label" x={speedEnd.x} y={speedEnd.y} textAnchor="start">
        {max}
      </text>
      {cruiseMark.value !== null && (
        <motion.g
          className="cluster-dial-cruise"
          data-leaving={cruiseMark.leaving ? '' : undefined}
          style={{ transform: markerTransform(cruisePoint, cruiseFraction) }}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: cruiseMark.leaving ? 0 : 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.42, ease: motionEase }}
        >
          <line className="cluster-dial-cruise-mark" x1="0" y1="7" x2="0" y2="1" />
        </motion.g>
      )}
      {mark.value !== null && (
        <motion.g
          className="cluster-limit"
          data-leaving={mark.leaving ? '' : undefined}
          style={{ transform: markerTransform(limitPoint, limitFraction) }}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: mark.leaving ? 0 : 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.42, ease: motionEase }}
        >
          <line className="cluster-limit-mark" x1="0" y1="-10" x2="0" y2="10" />
        </motion.g>
      )}
      {tacho && (
        <>
          <g className="cluster-dial-ticks cluster-rpm-ticks">
            {Array.from({ length: RPM_TICK_COUNT + 1 }, (_, index) => {
              const major = index % 2 === 0
              const fraction = index / RPM_TICK_COUNT
              const inner = pointOnArc(RPM_GAUGE, fraction, 31)
              const outer = pointOnArc(RPM_GAUGE, fraction, major ? 41 : 38)
              return (
                <line
                  key={index}
                  className={major ? 'cluster-dial-tick-major' : undefined}
                  x1={inner.x}
                  y1={inner.y}
                  x2={outer.x}
                  y2={outer.y}
                />
              )
            })}
          </g>
          <motion.path className="cluster-dial-rpm-track" d={arcPath(RPM_GAUGE)} {...marks(0.05, 0.3)} />
          <text className="cluster-dial-scale-label" x="147" y="130" textAnchor="end">0</text>
          <text className="cluster-dial-scale-label" x="213" y="130">2.5k</text>
          <text className="cluster-dial-gauge-label" x="180" y="108" textAnchor="middle">RPM</text>
          <motion.path
            className="cluster-dial-rpm"
            data-redline={rpmFraction >= RPM_REDLINE ? '' : undefined}
            d={arcPath(arcSlice(RPM_GAUGE, 0, rpmFraction))}
            style={{ strokeLinecap: rpmFraction > 0 ? 'round' : 'butt' }}
            {...marks(0.07, 0.3)}
          />
          {retarder > 0 && (
            <motion.path
              className="cluster-retarder-arc"
              d={arcPath(arcSlice(RPM_GAUGE, 0, Math.min(1, retarder / 8)))}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.7 }}
              transition={{ duration: 0.3, ease: motionEase }}
            />
          )}
          <motion.path
            className="cluster-rpm-redline"
            d={arcPath(arcSlice(RPM_GAUGE, RPM_REDLINE, 1))}
            {...marks(0.12, 0.52)}
          />
        </>
      )}
    </svg>
  )
})
