import { describe, expect, it } from 'vitest'
import { arcPath, arcSlice, pointOnArc, RPM_GAUGE, SPEED_GAUGE } from './clusterDialGeometry'

describe('cluster dial geometry', () => {
  it('maps the speed scale endpoints and crown', () => {
    expect(pointOnArc(SPEED_GAUGE, 0).x).toBeCloseTo(113.32)
    expect(pointOnArc(SPEED_GAUGE, 0).y).toBeCloseTo(138.5)
    expect(pointOnArc(SPEED_GAUGE, 0.5).x).toBeCloseTo(180)
    expect(pointOnArc(SPEED_GAUGE, 0.5).y).toBeCloseTo(23)
    expect(pointOnArc(SPEED_GAUGE, 1).x).toBeCloseTo(246.68)
    expect(pointOnArc(SPEED_GAUGE, 1).y).toBeCloseTo(138.5)
  })

  it('builds a major arc path and slices markers to their normalized scale range', () => {
    expect(arcPath(SPEED_GAUGE)).toContain('A 77 77 0 1 1')
    expect(arcSlice(SPEED_GAUGE, 0.25, 0.75)).toEqual({
      ...SPEED_GAUGE,
      startAngle: 210,
      sweepAngle: 120,
    })
    expect(arcSlice(SPEED_GAUGE, -1, 2)).toEqual(SPEED_GAUGE)
  })

  it('keeps the secondary RPM arc short and below the speed readout', () => {
    expect(pointOnArc(RPM_GAUGE, 0).x).toBeCloseTo(155.25)
    expect(pointOnArc(RPM_GAUGE, 0.5).x).toBeCloseTo(180)
    expect(pointOnArc(RPM_GAUGE, 0.5).y).toBeCloseTo(113)
    expect(pointOnArc(RPM_GAUGE, 1).x).toBeCloseTo(204.75)
  })
})