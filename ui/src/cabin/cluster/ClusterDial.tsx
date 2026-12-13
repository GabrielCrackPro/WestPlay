import { motion } from 'motion/react'
import { memo, useState } from 'react'
import { motionEase, seconds } from '../motion'
import { useLingering } from './useLingering'
import { useSmoothed } from './useSmoothed'

/**
 * The dash's speed ribbon: the moving speed and RPM traces, with the road limit and cruise markers. It is a module of
 * its own because it keeps a clock of its own — `useSmoothed` carries the two readings towards the truck's a frame at a
 * time, and only this SVG is redrawn while they travel, where the panel around it carries on at the rate the telemetry
 * arrives.
 */

/** The shared horizontal scale for speed, limit, cruise and engine speed. */
const RIBBON_START = 32
const RIBBON_WIDTH = 256
const SPEED_RIBBON_Y = 90
const RPM_RIBBON_Y = 117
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

/** What the dial draws, as plain numbers: a face (its top speed) and the two readings on it. */
interface ClusterDialProps {
  /** How far round the face the truck is, 0 (at rest) to 1 (the face's top speed). */
  speedShare: number
  /** The engine's share of its own scale, 0 to 1. */
  rpm: number
  /** The limit the route knows, in the face's own units (0 when there is none): marked across the ribbon. */
  limit: number
  /** The speed the cruise is holding, in the face's own units (0 when it holds none): marked on the ribbon. */
  cruise: number
  /** The face's top speed, in the driver's units: the end of the speed ribbon. */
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
 * The speed ribbon makes the digital speed the focal point and keeps related thresholds on one simple horizontal line.
 * The road limit and cruise set point use markers on the speed trace; the RPM trace is quieter and appears only when
 * selected in Settings.
 *
 * It is a component of its own because it keeps a clock of its own: `useSmoothed` carries the two readings towards the
 * truck's a frame at a time, and only this SVG is redrawn while they travel — the panels, the route and the notices
 * carry on at the rate the telemetry actually arrives. Memoised on plain numbers, so a reading that leaves the dial
 * alone costs it nothing.
 *
 * It opens the way a dash does when the electrics come on: the ribbon lit to the far end of its scale, held while the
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
  // The two readings as the ribbon shows them: eased a frame at a time, the speed opening with the power-up sweep.
  const shownSpeed = useSmoothed(speedShare, { from: 1, hold: SWEEP_HOLD_MS, sweep: SWEEP_MS })
  const shownRpm = useSmoothed(rpm)
  // The limit's mark: the sign's own clock (LIMIT_LEAVE_MS), so the mark and the sign leave the panel together. A
  // limit past the scale's top speed has no place on this ribbon and so isn't marked at all.
  const mark = useLingering(limit > 0 && limit <= max ? limit : null, LIMIT_LEAVE_MS)
  // The cruise's mark, by the same rules: the speed it holds, kept for one fade after the cruise is switched off,
  // and no mark at all for a set speed past the scale's top (there is nowhere on this ribbon to put it).
  const cruiseMark = useLingering(cruise > 0 && cruise <= max ? cruise : null, CRUISE_LEAVE_MS)

  // The face's parts each fade in at their own moment, on the groove's own clock: the remount as the boot clears plays
  // them once per boot. Reduced motion brings the whole face up at rest.
  const marks = (delay: number, duration: number) =>
    reduced
      ? { initial: false, animate: { opacity: 1 }, transition: { duration: 0 } }
      : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration, delay, ease: motionEase } }

  const speedEnd = RIBBON_START + RIBBON_WIDTH * shownSpeed
  const limitX = RIBBON_START + RIBBON_WIDTH * ((mark.value ?? 0) / max)
  const cruiseX = RIBBON_START + RIBBON_WIDTH * ((cruiseMark.value ?? 0) / max)
  const speedOverLimit = mark.value !== null && shownSpeed > mark.value / max

  return (
    <svg className="cluster-dial-ring" viewBox="0 0 360 150" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <g transform="translate(20 0)">
        <path
          className="cluster-dial-speed-frame"
          d="M76 29h19l13 13M76 71h19l13-13M244 29h-19l-13 13M244 71h-19l-13-13"
        />
        <path className="cluster-dial-speed-frame-accent" d="M96 29h5l4 4M96 71h5l4-4M224 29h-5l-4 4M224 71h-5l-4-4" />
        <g className="cluster-dial-ticks cluster-speed-ticks">
          {Array.from({ length: 21 }, (_, index) => {
            const x = RIBBON_START + (RIBBON_WIDTH * index) / 20
            const major = index % 5 === 0
            return (
              <line
                key={index}
                className={major ? 'cluster-dial-tick-major' : undefined}
                x1={x}
                y1="93"
                x2={x}
                y2={major ? '100' : '97'}
              />
            )
          })}
        </g>
        <text className="cluster-dial-ribbon-label" x="4" y={SPEED_RIBBON_Y + 2.5}>
          SPD
        </text>
        <motion.line
          className="cluster-dial-track"
          x1={RIBBON_START}
          y1={SPEED_RIBBON_Y}
          x2={RIBBON_START + RIBBON_WIDTH}
          y2={SPEED_RIBBON_Y}
          {...marks(0.04, 0.3)}
        />
        <motion.line
          className="cluster-dial-fill"
          x1={RIBBON_START}
          y1={SPEED_RIBBON_Y}
          x2={speedEnd}
          y2={SPEED_RIBBON_Y}
          style={{ strokeLinecap: shownSpeed > 0 ? 'round' : 'butt' }}
          {...marks(0.06, 0.3)}
        />
        {speedOverLimit && (
          <line
            className="cluster-dial-speed-over-limit"
            x1={limitX}
            y1={SPEED_RIBBON_Y}
            x2={speedEnd}
            y2={SPEED_RIBBON_Y}
          />
        )}
        <text className="cluster-dial-scale-label" x={RIBBON_START} y="107">
          0
        </text>
        <text className="cluster-dial-scale-label" x={RIBBON_START + RIBBON_WIDTH} y="107" textAnchor="end">
          {max}
        </text>
        {cruiseMark.value !== null && (
          <motion.g
            className="cluster-dial-cruise"
            data-leaving={cruiseMark.leaving ? '' : undefined}
            style={{ transform: `translateX(${cruiseX}px)` }}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: cruiseMark.leaving ? 0 : 1 }}
            transition={reduced ? { duration: 0 } : { duration: 0.42, ease: motionEase }}
          >
            <line className="cluster-dial-cruise-mark" x1="0" y1="80" x2="0" y2="92" />
          </motion.g>
        )}
        {mark.value !== null && (
          <motion.g
            className="cluster-limit"
            data-leaving={mark.leaving ? '' : undefined}
            style={{ transform: `translateX(${limitX}px)` }}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: mark.leaving ? 0 : 1 }}
            transition={reduced ? { duration: 0 } : { duration: 0.42, ease: motionEase }}
          >
            <line className="cluster-limit-mark" x1="0" y1="76" x2="0" y2="96" />
          </motion.g>
        )}
        {tacho && (
          <>
            <g className="cluster-dial-ticks cluster-rpm-ticks">
              {Array.from({ length: 11 }, (_, index) => {
                const x = RIBBON_START + (RIBBON_WIDTH * index) / 10
                const major = index % 2 === 0
                return (
                  <line
                    key={index}
                    className={major ? 'cluster-dial-tick-major' : undefined}
                    x1={x}
                    y1="120"
                    x2={x}
                    y2={major ? '126' : '124'}
                  />
                )
              })}
            </g>
            <text className="cluster-dial-ribbon-label" x="4" y={RPM_RIBBON_Y + 2.5}>
              RPM
            </text>
            <motion.line
              className="cluster-dial-rpm-track"
              x1={RIBBON_START}
              y1={RPM_RIBBON_Y}
              x2={RIBBON_START + RIBBON_WIDTH}
              y2={RPM_RIBBON_Y}
              {...marks(0.05, 0.3)}
            />
            <text className="cluster-dial-scale-label" x={RIBBON_START} y="137">
              0
            </text>
            <text className="cluster-dial-scale-label" x={RIBBON_START + RIBBON_WIDTH} y="137" textAnchor="end">
              2.5k
            </text>
            <motion.line
              className="cluster-dial-rpm"
              data-redline={shownRpm >= RPM_REDLINE ? '' : undefined}
              x1={RIBBON_START}
              y1={RPM_RIBBON_Y}
              x2={RIBBON_START + RIBBON_WIDTH * shownRpm}
              y2={RPM_RIBBON_Y}
              style={{ strokeLinecap: shownRpm > 0 ? 'round' : 'butt' }}
              {...marks(0.07, 0.3)}
            />
            <motion.line
              className="cluster-rpm-redline"
              x1={RIBBON_START + RIBBON_WIDTH * RPM_REDLINE}
              y1={RPM_RIBBON_Y}
              x2={RIBBON_START + RIBBON_WIDTH}
              y2={RPM_RIBBON_Y}
              {...marks(0.12, 0.52)}
            />
            {retarder > 0 && (
              <motion.line
                className="cluster-retarder-arc"
                x1={RIBBON_START}
                y1={RPM_RIBBON_Y}
                x2={RIBBON_START + RIBBON_WIDTH * Math.min(1, retarder / 8)}
                y2={RPM_RIBBON_Y}
                style={{ strokeLinecap: 'butt' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.7 }}
                transition={{ duration: 0.3, ease: motionEase }}
              />
            )}
          </>
        )}
      </g>
    </svg>
  )
})
