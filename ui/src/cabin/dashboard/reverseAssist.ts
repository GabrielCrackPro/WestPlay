export interface ReverseGuide {
  startX: number
  startY: number
  control1X: number
  control1Y: number
  control2X: number
  control2Y: number
  endX: number
  endY: number
}

export interface ReverseTracePose {
  x: number
  z: number
  heading: number
}

export interface ReverseTraceSample extends ReverseTracePose {
  speed: number
  trailerPose?: ReverseTracePose | null
}

export interface ReverseTracePoint {
  x: number
  z: number
}

export interface ReverseTrace {
  points: ReverseTracePoint[]
  trailerPoints: ReverseTracePoint[]
  last: ReverseTracePose | null
  trailerLast: ReverseTracePose | null
  distanceM: number
  turnDegrees: number
}

export interface ReverseTraceViewPoint {
  x: number
  y: number
}

export interface ReverseAxleView {
  y: number
  wheelX: number[]
}

const MAX_GUIDE_BEND = 54
const MAX_TRACE_POINTS = 140
const TRACE_POINT_SPACING = 0.2
const TELEPORT_DISTANCE = 40
export const REVERSE_ARTICULATION_THRESHOLDS = [30, 45, 60] as const
export type ReverseArticulationThreshold = (typeof REVERSE_ARTICULATION_THRESHOLDS)[number]
export const DEFAULT_REVERSE_ARTICULATION_THRESHOLD: ReverseArticulationThreshold = 45
export const REVERSE_TRACE_PIXELS_PER_METER = 24
const TRACE_CENTER_X = 440
const TRACE_CENTER_Y = 365

export function emptyReverseTrace(): ReverseTrace {
  return { points: [], trailerPoints: [], last: null, trailerLast: null, distanceM: 0, turnDegrees: 0 }
}

/** Record the actual reversing path; large position jumps start a fresh trace. */
export function updateReverseTrace(trace: ReverseTrace, sample: ReverseTraceSample, paused = false): ReverseTrace {
  if (
    paused ||
    !Number.isFinite(sample.x) ||
    !Number.isFinite(sample.z) ||
    !Number.isFinite(sample.heading) ||
    !Number.isFinite(sample.speed)
  ) {
    return trace
  }

  const pose = { x: sample.x, z: sample.z, heading: normalizeHeading(sample.heading) }
  const trailerPose = isValidPose(sample.trailerPose)
    ? { ...sample.trailerPose, heading: normalizeHeading(sample.trailerPose.heading) }
    : null
  if (!trace.last) {
    return {
      ...trace,
      points: [{ x: pose.x, z: pose.z }],
      trailerPoints: trailerPose ? [{ x: trailerPose.x, z: trailerPose.z }] : [],
      last: pose,
      trailerLast: trailerPose,
    }
  }

  const distance = Math.hypot(pose.x - trace.last.x, pose.z - trace.last.z)
  if (distance > TELEPORT_DISTANCE) {
    return {
      ...emptyReverseTrace(),
      points: [{ x: pose.x, z: pose.z }],
      trailerPoints: trailerPose ? [{ x: trailerPose.x, z: trailerPose.z }] : [],
      last: pose,
      trailerLast: trailerPose,
    }
  }

  const reversing = sample.speed < -0.15
  const moved = distance > 0.015
  const turn = shortestTurn(trace.last.heading, pose.heading) * 360
  const points =
    distanceFromLastPoint(trace.points, pose) >= TRACE_POINT_SPACING
      ? [...trace.points, { x: pose.x, z: pose.z }].slice(-MAX_TRACE_POINTS)
      : trace.points
  let trailerPoints = trailerPose ? trace.trailerPoints : []
  let trailerLast = trailerPose ? trace.trailerLast : null
  if (trailerPose) {
    if (!trailerLast || Math.hypot(trailerPose.x - trailerLast.x, trailerPose.z - trailerLast.z) > TELEPORT_DISTANCE) {
      trailerPoints = [{ x: trailerPose.x, z: trailerPose.z }]
    } else if (distanceFromLastPoint(trailerPoints, trailerPose) >= TRACE_POINT_SPACING) {
      trailerPoints = [...trailerPoints, { x: trailerPose.x, z: trailerPose.z }].slice(-MAX_TRACE_POINTS)
    }
    trailerLast = trailerPose
  }

  return {
    points,
    trailerPoints,
    last: pose,
    trailerLast,
    distanceM: trace.distanceM + (reversing ? distance : 0),
    turnDegrees: trace.turnDegrees + (reversing && moved ? turn : 0),
  }
}

/** Project the measured path into a top-down view aligned to the truck's current heading. */
export function reverseTracePointsInView(
  points: readonly ReverseTracePoint[],
  current: ReverseTracePose,
  scale = REVERSE_TRACE_PIXELS_PER_METER,
): ReverseTraceViewPoint[] {
  if (!Number.isFinite(current.x) || !Number.isFinite(current.z) || !Number.isFinite(current.heading)) return []

  const angle = normalizeHeading(current.heading) * Math.PI * 2
  const rightX = Math.cos(angle)
  const rightZ = Math.sin(angle)
  const forwardX = -Math.sin(angle)
  const forwardZ = Math.cos(angle)

  return points
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.z))
    .map((point) => {
      const dx = point.x - current.x
      const dz = point.z - current.z
      const right = dx * rightX + dz * rightZ
      const forward = dx * forwardX + dz * forwardZ
      return { x: TRACE_CENTER_X + right * scale, y: TRACE_CENTER_Y + forward * scale }
    })
}

/** Fit the configured wheel positions into the generic rig silhouette, preserving axle order and spacing. */
export function reverseAxlesInView(
  wheelPositions: readonly (readonly number[])[],
  vehicle: 'truck' | 'trailer',
): ReverseAxleView[] {
  const wheels = wheelPositions
    .filter(
      (position) =>
        position.length >= 3 &&
        position.slice(0, 3).every(Number.isFinite) &&
        (position[0] !== 0 || position[1] !== 0 || position[2] !== 0),
    )
    .map((position) => ({ x: position[0], z: position[2] }))
    .sort((left, right) => left.z - right.z)
  if (!wheels.length) return []

  const axles: { z: number; wheelX: number[] }[] = []
  for (const wheel of wheels) {
    const axle = axles[axles.length - 1]
    if (!axle || Math.abs(wheel.z - axle.z) > 0.4) {
      axles.push({ z: wheel.z, wheelX: [wheel.x] })
      continue
    }
    axle.z = (axle.z * axle.wheelX.length + wheel.z) / (axle.wheelX.length + 1)
    axle.wheelX.push(wheel.x)
  }

  const minZ = axles[0].z
  const maxZ = axles[axles.length - 1].z
  const minX = Math.min(...wheels.map((wheel) => wheel.x))
  const maxX = Math.max(...wheels.map((wheel) => wheel.x))
  const xStart = vehicle === 'truck' ? 308 : 293
  const xEnd = vehicle === 'truck' ? 412 : 427
  const yStart = vehicle === 'truck' ? 353 : 172
  const yEnd = vehicle === 'truck' ? 440 : 228

  return axles.map((axle) => ({
    y: minZ === maxZ ? (yStart + yEnd) / 2 : yStart + ((axle.z - minZ) / (maxZ - minZ)) * (yEnd - yStart),
    wheelX: axle.wheelX
      .map((x) => (minX === maxX ? (xStart + xEnd) / 2 : xStart + ((x - minX) / (maxX - minX)) * (xEnd - xStart)))
      .sort((left, right) => left - right),
  }))
}

function distanceFromLastPoint(points: readonly ReverseTracePoint[], pose: ReverseTracePose): number {
  const last = points[points.length - 1]
  return last ? Math.hypot(pose.x - last.x, pose.z - last.z) : Number.POSITIVE_INFINITY
}

function normalizeHeading(heading: number): number {
  return ((heading % 1) + 1) % 1
}

function isValidPose(pose: ReverseTracePose | null | undefined): pose is ReverseTracePose {
  return !!pose && Number.isFinite(pose.x) && Number.isFinite(pose.z) && Number.isFinite(pose.heading)
}

function shortestTurn(from: number, to: number): number {
  return ((((to - from + 1.5) % 1) + 1) % 1) - 0.5
}

/** Signed, shortest articulation angle in degrees; positive follows the game's left-turn heading direction. */
export function trailerArticulationDegrees(truckHeading: number, trailerHeading: number): number | null {
  if (!Number.isFinite(truckHeading) || !Number.isFinite(trailerHeading)) return null
  const degrees = shortestTurn(normalizeHeading(truckHeading), normalizeHeading(trailerHeading)) * 360
  return Math.abs(degrees) < 1e-9 ? 0 : degrees
}

/** An optional articulation advisory for a measured angle while reverse is selected; it is not a clearance sensor. */
export function articulationWarningActive(
  displayedGear: number | null | undefined,
  angle: number | null,
  enabled: boolean,
  threshold: ReverseArticulationThreshold,
): boolean {
  return (
    enabled &&
    reverseAssistActive(displayedGear) &&
    angle !== null &&
    Number.isFinite(angle) &&
    Math.abs(angle) >= threshold
  )
}

/** Reverse is any negative displayed gear; invalid or missing telemetry never activates the panel. */
export function reverseAssistActive(displayedGear: number | null | undefined): boolean {
  return typeof displayedGear === 'number' && Number.isFinite(displayedGear) && displayedGear < 0
}

/** SCS steering is positive to the left; keep missing and extreme values from producing wild geometry. */
export function reverseSteering(steering: number): number {
  if (!Number.isFinite(steering)) return 0
  return Math.max(-1, Math.min(1, steering))
}

/** Keep the steering-only preview prominent only while fresh telemetry confirms the truck is backing up. */
export function reversePreviewActive(speed: number, paused: boolean, fresh: boolean): boolean {
  return fresh && !paused && Number.isFinite(speed) && speed < -0.15
}

/** A steering-input reference behind the truck, not a vehicle-physics or trailer-path prediction. */
export function reverseGuideOf(side: -1 | 1, steering: number): ReverseGuide {
  const startX = 440 + side * 52
  // Positive steering is left, which is negative X in this top-down view.
  const bendX = -reverseSteering(steering) * MAX_GUIDE_BEND
  const startY = 325
  const distance = startY - 24
  return {
    startX,
    startY,
    control1X: startX + bendX * 0.2,
    control1Y: startY - distance * 0.34,
    control2X: startX + bendX * 0.74,
    control2Y: startY - distance * 0.78,
    endX: startX + bendX,
    endY: 24,
  }
}

/** The steering marker's horizontal position on a centered, left-to-right scale. */
export function steeringPosition(steering: number): number {
  return 50 - reverseSteering(steering) * 48
}
