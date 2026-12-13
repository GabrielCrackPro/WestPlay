export interface DialArc {
  cx: number
  cy: number
  radius: number
  startAngle: number
  sweepAngle: number
}

export interface DialPoint {
  x: number
  y: number
}

export const SPEED_GAUGE: DialArc = {
  cx: 180,
  cy: 100,
  radius: 77,
  startAngle: 150,
  sweepAngle: 240,
}

export const RPM_GAUGE: DialArc = {
  cx: 180,
  cy: 148,
  radius: 35,
  startAngle: 225,
  sweepAngle: 90,
}

export function pointOnArc(arc: DialArc, fraction: number, radius = arc.radius): DialPoint {
  const angle = ((arc.startAngle + arc.sweepAngle * fraction) * Math.PI) / 180
  return {
    x: arc.cx + radius * Math.cos(angle),
    y: arc.cy + radius * Math.sin(angle),
  }
}

export function arcSlice(arc: DialArc, from: number, to: number): DialArc {
  const start = Math.max(0, Math.min(1, from))
  const end = Math.max(0, Math.min(1, to))
  return {
    ...arc,
    startAngle: arc.startAngle + arc.sweepAngle * start,
    sweepAngle: arc.sweepAngle * (end - start),
  }
}

function coordinate(value: number): string {
  return String(Number(value.toFixed(2)))
}

export function arcPath(arc: DialArc): string {
  if (arc.sweepAngle === 0) return ''

  const start = pointOnArc(arc, 0)
  const end = pointOnArc(arc, 1)
  const largeArc = Math.abs(arc.sweepAngle) > 180 ? 1 : 0
  const sweep = arc.sweepAngle > 0 ? 1 : 0
  return [
    'M',
    `${coordinate(start.x)} ${coordinate(start.y)}`,
    'A',
    `${coordinate(arc.radius)} ${coordinate(arc.radius)}`,
    `0 ${largeArc} ${sweep}`,
    `${coordinate(end.x)} ${coordinate(end.y)}`,
  ].join(' ')
}