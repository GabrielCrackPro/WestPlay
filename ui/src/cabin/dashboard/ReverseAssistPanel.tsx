import { useEffect, useState } from 'react'
import { formatGear } from '../../shared/format'
import { useUnits } from '../state/units'
import { useCabin, useLive } from '../state/store'
import { useText } from '../state/text'
import {
  articulationWarningActive,
  emptyReverseTrace,
  REVERSE_TRACE_PIXELS_PER_METER,
  reverseAxlesInView,
  type ReverseGuide,
  reverseGuideOf,
  reversePreviewActive,
  reverseSteering,
  reverseTracePointsInView,
  steeringPosition,
  trailerArticulationDegrees,
  updateReverseTrace,
} from './reverseAssist'
import './reverseAssist.css'

function guidePathOf(guide: ReverseGuide): string {
  return [
    `M${guide.startX} ${guide.startY}`,
    `C ${guide.control1X} ${guide.control1Y}, ${guide.control2X} ${guide.control2Y},`,
    `${guide.endX} ${guide.endY}`,
  ].join(' ')
}

function sweptAreaOf(leftGuide: ReverseGuide, rightGuide: ReverseGuide): string {
  return [
    guidePathOf(leftGuide),
    `L${rightGuide.endX} ${rightGuide.endY}`,
    `C ${rightGuide.control2X} ${rightGuide.control2Y}, ${rightGuide.control1X} ${rightGuide.control1Y},`,
    `${rightGuide.startX} ${rightGuide.startY} Z`,
  ].join(' ')
}

/** A measured truck-path trace with a steering-only preview; neither is a camera or obstacle detector. */
export function ReverseAssist() {
  const telemetry = useLive((state) => state.telemetry)
  const truck = useLive((state) => state.truck)
  const trailer = useLive((state) => state.trailer)
  const articulationWarningEnabled = useCabin((state) => state.reverseArticulationWarning)
  const articulationThreshold = useCabin((state) => state.reverseArticulationThreshold)
  const text = useText().reverseAssist
  const units = useUnits()
  const [trace, setTrace] = useState(emptyReverseTrace)
  const [telemetryFresh, setTelemetryFresh] = useState(false)

  useEffect(() => {
    let staleTimeout: ReturnType<typeof setTimeout> | null = null
    const unsubscribe = useLive.subscribe((state, previous) => {
      const current = state.telemetry
      if (!current || current === previous.telemetry) return
      setTrace((trace) =>
        updateReverseTrace(
          trace,
          {
            x: current.x,
            z: current.z,
            heading: current.heading,
            speed: current.speed,
            trailerPose:
              current.trailerAttached && current.trailerPoseKnown
                ? { x: current.trailerX, z: current.trailerZ, heading: current.trailerHeading }
                : null,
          },
          current.paused,
        ),
      )
      setTelemetryFresh(true)
      if (staleTimeout) clearTimeout(staleTimeout)
      staleTimeout = setTimeout(() => setTelemetryFresh(false), 750)
    })
    return () => {
      unsubscribe()
      if (staleTimeout) clearTimeout(staleTimeout)
    }
  }, [])

  if (!telemetry) return null

  const steering = reverseSteering(telemetry.steering)
  const percent = Math.round(Math.abs(steering) * 100)
  const direction = steering > 0.02 ? text.left : steering < -0.02 ? text.right : text.center
  const steeringLabel = `${text.steering}: ${direction}, ${percent}%`
  const previewActive = reversePreviewActive(telemetry.speed, telemetry.paused, telemetryFresh)
  const tracePoints = reverseTracePointsInView(trace.points, telemetry)
  const traceLine = tracePoints.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
  const traceStart = tracePoints.length > 1 ? tracePoints[0] : null
  const truckBreadcrumbs = tracePoints
    .filter((_, index) => index === 0 || index % 4 === 0 || index === tracePoints.length - 1)
    .map((point, index, points) => ({
      ...point,
      opacity: 0.14 + (points.length > 1 ? (index / (points.length - 1)) * 0.58 : 0.58),
    }))
  const trailerTracePoints = reverseTracePointsInView(trace.trailerPoints, telemetry)
  const trailerTraceLine = trailerTracePoints.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
  const trailerTraceEnd = trailerTracePoints[trailerTracePoints.length - 1]
  const trailerAngle =
    telemetry.trailerAttached && telemetry.trailerPoseKnown && telemetryFresh
      ? trailerArticulationDegrees(telemetry.heading, telemetry.trailerHeading)
      : null
  const showArticulationWarning = articulationWarningActive(
    telemetry.displayedGear,
    trailerAngle,
    articulationWarningEnabled,
    articulationThreshold,
  )
  const trailerAngleValue = trailerAngle === null ? '—' : `${trailerAngle > 0 ? '+' : ''}${Math.round(trailerAngle)}°`
  const truckAxles = reverseAxlesInView((truck?.wheelPositions ?? []).slice(0, truck?.wheelCount ?? 0), 'truck')
  const trailerAxles = reverseAxlesInView((trailer?.wheelPositions ?? []).slice(0, trailer?.wheelCount ?? 0), 'trailer')
  const turnDegrees = Math.round(Math.abs(trace.turnDegrees))
  const turnDirection = turnDegrees < 1 ? text.center : trace.turnDegrees > 0 ? text.left : text.right
  const leftGuide = reverseGuideOf(-1, steering)
  const rightGuide = reverseGuideOf(1, steering)
  const leftGuidePath = guidePathOf(leftGuide)
  const rightGuidePath = guidePathOf(rightGuide)
  const sweptArea = sweptAreaOf(leftGuide, rightGuide)
  const scaleBarEndX = 28 + 5 * REVERSE_TRACE_PIXELS_PER_METER

  return (
    <section className="map-tile dashboard reverse-assist" aria-label={text.title}>
      <header className="reverse-assist-header">
        <span className="reverse-assist-gear" aria-hidden>
          {formatGear(telemetry.displayedGear)}
        </span>
        <div className="reverse-assist-legend" role="group" aria-label={text.title}>
          <span>
            <i className="reverse-assist-legend-truck" aria-hidden />
            {text.truckPath}
          </span>
          <span>
            <i className="reverse-assist-legend-trailer" aria-hidden />
            {text.trailerPath}
          </span>
          <span>
            <i className="reverse-assist-legend-steering" aria-hidden />
            {text.steeringPreview}
          </span>
        </div>
      </header>

      <div className="reverse-assist-content">
        <div className="reverse-assist-visual">
          <svg className="reverse-assist-graphic" viewBox="0 0 880 520" aria-hidden>
            <defs>
              <pattern id="reverse-grid" width="36" height="36" patternUnits="userSpaceOnUse">
                <path d="M 36 0 H 0 V 36" className="reverse-assist-grid" />
              </pattern>
              <linearGradient id="reverse-path-fill" x1="0" x2="0" y1="1" y2="0">
                <stop offset="0" className="reverse-assist-fill-start" />
                <stop offset="1" className="reverse-assist-fill-end" />
              </linearGradient>
            </defs>
            <rect width="880" height="520" fill="url(#reverse-grid)" />
            <path d="M440 16 V500" className="reverse-assist-centerline" />
            <polyline points={traceLine} className="reverse-assist-history" />
            {truckBreadcrumbs.map((point, index) => (
              <circle
                key={`truck-${index}`}
                cx={point.x}
                cy={point.y}
                r="3.2"
                className="reverse-assist-breadcrumb"
                style={{ opacity: point.opacity }}
              />
            ))}
            {traceStart && (
              <circle cx={traceStart.x} cy={traceStart.y} r="6" className="reverse-assist-history-start" />
            )}
            {trailerTracePoints.length > 1 && (
              <polyline points={trailerTraceLine} className="reverse-assist-trailer-history" />
            )}
            {trailerTraceEnd && (
              <circle
                cx={trailerTraceEnd.x}
                cy={trailerTraceEnd.y}
                r="5"
                className="reverse-assist-trailer-history-end"
              />
            )}
            <g className="reverse-assist-steering-preview" data-active={previewActive}>
              <path d={sweptArea} className="reverse-assist-swept-area" />
              <path d={leftGuidePath} className="reverse-assist-guide" />
              <path d={rightGuidePath} className="reverse-assist-guide" />
            </g>
            <g className="reverse-assist-scale">
              <text x="88" y="456" textAnchor="middle">
                {units.distance(5)}
              </text>
              <path d={`M28 466 H${scaleBarEndX} M28 460 V472 M${scaleBarEndX} 460 V472`} />
            </g>
            <text x="850" y="500" textAnchor="end" className="reverse-assist-not-to-scale">
              {text.notToScale}
            </text>

            {telemetry.trailerAttached && (
              <g
                className="reverse-assist-trailer"
                transform={`translate(80 0) rotate(${trailerAngle ?? 0} 360 322) translate(360 322) scale(1.24) translate(-360 -322)`}
                data-measured={trailerAngle !== null}
              >
                <rect className="reverse-assist-trailer-body" x="306" y="128" width="108" height="188" rx="9" />
                <path className="reverse-assist-trailer-roof" d="M316 158 H404 V296 H316 Z" />
                <path
                  className="reverse-assist-trailer-ribs"
                  d="M316 168 H404 M316 180 H404 M316 192 H404 M316 204 H404 M316 216 H404 M316 228 H404 M316 240 H404 M316 252 H404 M316 264 H404 M316 276 H404 M316 288 H404"
                />
                <path className="reverse-assist-trailer-rails" d="M323 158 V298 M397 158 V298" />
                <path
                  className="reverse-assist-trailer-doors"
                  d="M360 130 V153 M353 139 H357 M363 139 H367 M310 154 H410"
                />
                <path className="reverse-assist-trailer-rear" d="M308 129 H412 M308 155 H412" />
                <rect x="309" y="132" width="5" height="10" rx="1" className="reverse-assist-lamp" />
                <rect x="406" y="132" width="5" height="10" rx="1" className="reverse-assist-lamp" />
                {trailerAxles.length > 0 ? (
                  trailerAxles.map((axle, axleIndex) => {
                    const axleStartX = axle.wheelX.length > 1 ? axle.wheelX[0] : axle.wheelX[0] - 8
                    const axleEndX = axle.wheelX.length > 1 ? axle.wheelX[axle.wheelX.length - 1] : axle.wheelX[0] + 8
                    return (
                      <g key={`trailer-axle-${axleIndex}`}>
                        <path className="reverse-assist-trailer-axle" d={`M${axleStartX} ${axle.y} H${axleEndX}`} />
                        {axle.wheelX.map((x, wheelIndex) => (
                          <g key={`trailer-wheel-${axleIndex}-${wheelIndex}`}>
                            <rect
                              x={x - 6.5}
                              y={axle.y - 9}
                              width="13"
                              height="18"
                              rx="5"
                              className="reverse-assist-wheel"
                            />
                            <path className="reverse-assist-wheel-rim" d={`M${x} ${axle.y - 5} V${axle.y + 5}`} />
                          </g>
                        ))}
                      </g>
                    )
                  })
                ) : (
                  <>
                    <path className="reverse-assist-trailer-axle" d="M313 192 H407 M313 208 H407" />
                    <rect x="293" y="183" width="13" height="18" rx="5" className="reverse-assist-wheel" />
                    <rect x="293" y="199" width="13" height="18" rx="5" className="reverse-assist-wheel" />
                    <rect x="414" y="183" width="13" height="18" rx="5" className="reverse-assist-wheel" />
                    <rect x="414" y="199" width="13" height="18" rx="5" className="reverse-assist-wheel" />
                    <path
                      className="reverse-assist-wheel-rim"
                      d="M299 187 V197 M299 203 V213 M421 187 V197 M421 203 V213"
                    />
                  </>
                )}
                <path className="reverse-assist-landing-gear" d="M328 302 V313 H337 M392 302 V313 H383" />
                <path className="reverse-assist-coupling" d="M350 315 L360 322 L370 315" />
              </g>
            )}

            <g
              className="reverse-assist-truck"
              transform="translate(80 0) translate(360 325) scale(1.14) translate(-360 -325)"
            >
              <path className="reverse-assist-chassis" d="M331 325 V428 M389 325 V428 M331 328 H389 M331 425 H389" />
              <ellipse cx="360" cy="326" rx="18" ry="7" className="reverse-assist-fifth-wheel" />
              {truckAxles.length > 0 ? (
                truckAxles.map((axle, axleIndex) => {
                  const axleStartX = axle.wheelX.length > 1 ? axle.wheelX[0] : axle.wheelX[0] - 8
                  const axleEndX = axle.wheelX.length > 1 ? axle.wheelX[axle.wheelX.length - 1] : axle.wheelX[0] + 8
                  return (
                    <g key={`truck-axle-${axleIndex}`}>
                      <path className="reverse-assist-axles" d={`M${axleStartX} ${axle.y} H${axleEndX}`} />
                      {axle.wheelX.map((x, wheelIndex) => (
                        <g key={`truck-wheel-${axleIndex}-${wheelIndex}`}>
                          <rect
                            x={x - 6.5}
                            y={axle.y - 10}
                            width="13"
                            height="20"
                            rx="5"
                            className="reverse-assist-wheel"
                          />
                          <path className="reverse-assist-wheel-rim" d={`M${x} ${axle.y - 5} V${axle.y + 5}`} />
                        </g>
                      ))}
                    </g>
                  )
                })
              ) : (
                <>
                  <path className="reverse-assist-axles" d="M321 353 H399 M321 374 H399 M316 440 H404" />
                  <rect x="308" y="343" width="13" height="20" rx="5" className="reverse-assist-wheel" />
                  <rect x="308" y="364" width="13" height="20" rx="5" className="reverse-assist-wheel" />
                  <rect x="399" y="343" width="13" height="20" rx="5" className="reverse-assist-wheel" />
                  <rect x="399" y="364" width="13" height="20" rx="5" className="reverse-assist-wheel" />
                  <rect x="305" y="430" width="13" height="22" rx="5" className="reverse-assist-wheel" />
                  <rect x="402" y="430" width="13" height="22" rx="5" className="reverse-assist-wheel" />
                  <path
                    className="reverse-assist-wheel-rim"
                    d="M314 348 V358 M314 369 V379 M405 348 V358 M405 369 V379 M311 436 V446 M409 436 V446"
                  />
                </>
              )}
              <path
                className="reverse-assist-fuel-tank"
                d="M323 390 Q323 386 328 386 H336 V414 H328 Q323 414 323 410 Z M384 386 H392 Q397 386 397 390 V410 Q397 414 392 414 H384 Z"
              />
              <path
                className="reverse-assist-cab"
                d="M333 418 H387 Q401 418 401 432 V474 Q401 487 389 491 H331 Q319 487 319 474 V432 Q319 418 333 418 Z"
              />
              <path className="reverse-assist-cab-roof" d="M330 427 Q360 421 390 427 V455 Q360 450 330 455 Z" />
              <path className="reverse-assist-windscreen" d="M324 464 Q360 454 396 464 L390 480 H330 Z" />
              <path className="reverse-assist-cab-detail" d="M333 435 V451 M387 435 V451 M338 483 H382" />
              <path className="reverse-assist-mirror" d="M319 432 H309 V445 H319 M401 432 H411 V445 H401" />
              <path className="reverse-assist-bumper" d="M330 493 H390" />
              <rect x="329" y="484" width="9" height="6" rx="2" className="reverse-assist-headlamp" />
              <rect x="382" y="484" width="9" height="6" rx="2" className="reverse-assist-headlamp" />
            </g>
          </svg>
        </div>

        <aside className="reverse-assist-readout" aria-label={text.title}>
          <div className="reverse-assist-metrics">
            <div className="reverse-assist-metric">
              <span>{text.speed}</span>
              <strong>
                {units.speed(telemetry.speed)} <small>{units.labels.speed}</small>
              </strong>
            </div>
            <div className="reverse-assist-metric">
              <span>{text.distanceBacked}</span>
              <strong>{units.distance(trace.distanceM)}</strong>
            </div>
            <div className="reverse-assist-metric">
              <span>{text.headingChange}</span>
              <strong>
                {turnDirection} {turnDegrees}°
              </strong>
            </div>
            <div className="reverse-assist-metric">
              <span>{text.trailerAngle}</span>
              <strong>{trailerAngleValue}</strong>
            </div>
          </div>

          {showArticulationWarning && (
            <div className="reverse-assist-angle-alert" role="status">
              <span aria-hidden>!</span>
              <strong>{text.articulationWarning}</strong>
            </div>
          )}

          <div className="reverse-assist-steering">
            <div className="reverse-assist-steering-heading">
              <div>
                <span className="reverse-assist-kicker">{text.steering}</span>
                <strong>{direction}</strong>
              </div>
              <b className="reverse-assist-percent">{percent}%</b>
            </div>
            <div
              className="reverse-assist-steering-track"
              role="meter"
              aria-label={steeringLabel}
              aria-valuemin={-100}
              aria-valuemax={100}
              aria-valuenow={Math.round(steering * 100)}
              aria-valuetext={steeringLabel}
            >
              <span className="reverse-assist-steering-center" />
              <span className="reverse-assist-steering-marker" style={{ left: `${steeringPosition(steering)}%` }} />
            </div>
            <div className="reverse-assist-steering-directions">
              <span>{text.left}</span>
              <span>{text.right}</span>
            </div>
          </div>

          <div className="reverse-assist-trailer-status">
            <span className="reverse-assist-status-mark" aria-hidden>
              {telemetry.trailerAttached ? '✓' : '–'}
            </span>
            <strong>{telemetry.trailerAttached ? text.trailerSchematic : text.noTrailer}</strong>
          </div>

          <div className="reverse-assist-limitations">
            <span className="reverse-assist-caveat-mark" aria-hidden>
              !
            </span>
            <p>{text.limitations}</p>
          </div>
        </aside>
      </div>
    </section>
  )
}
