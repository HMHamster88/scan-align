import { describe, expect, it } from 'vitest'
import { Matrix4, Vector3 } from 'three'
import { boundsFromPositions, diagonalOf, transformedBounds } from '../src/align/bounds'
import { alignPlaneToXY, dropPlaneToZero } from '../src/align/plane'
import { alignLineToPlane, wrapHalfPi } from '../src/align/yaw'

function v(x: number, y: number, z: number): Vector3 {
  return new Vector3(x, y, z)
}

function apply(matrix: Matrix4, point: Vector3): Vector3 {
  return point.clone().applyMatrix4(matrix)
}

describe('bounds', () => {
  it('computes center and size of a triangle soup', () => {
    const positions = new Float32Array([
      0, 0, 0,
      10, 0, 0,
      0, 20, 0,
    ])
    const bounds = boundsFromPositions(positions)
    expect(bounds.size.x).toBeCloseTo(10)
    expect(bounds.size.y).toBeCloseTo(20)
    expect(bounds.size.z).toBeCloseTo(0)
    expect(bounds.center.x).toBeCloseTo(5)
    expect(bounds.center.y).toBeCloseTo(10)
    expect(diagonalOf(bounds)).toBeCloseTo(Math.hypot(10, 20))
  })

  it('measures exact bounds after a transform', () => {
    const positions = new Float32Array([
      -1, -1, -1,
      1, 1, 1,
      1, -1, -1,
    ])
    const rotation = new Matrix4().makeRotationX(Math.PI / 2)
    const bounds = transformedBounds(positions, rotation)
    expect(bounds.size.x).toBeCloseTo(2)
    expect(bounds.size.y).toBeCloseTo(2)
    expect(bounds.size.z).toBeCloseTo(2)
  })
})

describe('alignPlaneToXY', () => {
  const p1 = { x: 0, y: 0, z: 0 }
  const p2 = { x: 10, y: 0, z: 5 }
  const p3 = { x: 0, y: 10, z: 5 }
  const centroid = { x: 5, y: 5, z: -20 }

  it('makes the picked points horizontal and puts the body above the plane', () => {
    const result = alignPlaneToXY(p1, p2, p3, centroid, 30)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    const a = apply(result.matrix, v(p1.x, p1.y, p1.z))
    const b = apply(result.matrix, v(p2.x, p2.y, p2.z))
    const c = apply(result.matrix, v(p3.x, p3.y, p3.z))
    expect(a.z).toBeCloseTo(b.z, 6)
    expect(b.z).toBeCloseTo(c.z, 6)

    const center = apply(result.matrix, v(centroid.x, centroid.y, centroid.z))
    expect(center.z).toBeGreaterThan(a.z)

    expect(a.distanceTo(b)).toBeCloseTo(v(p1.x, p1.y, p1.z).distanceTo(v(p2.x, p2.y, p2.z)))
    expect(result.tiltDeg).toBeGreaterThan(0)
    expect(result.tiltDeg).toBeCloseTo(35.26, 1)
  })

  it('drops the picked plane to Z = 0', () => {
    const result = alignPlaneToXY(p1, p2, p3, centroid, 30)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    const matrix = dropPlaneToZero(result.matrix, p1)
    const a = apply(matrix, v(p1.x, p1.y, p1.z))
    const b = apply(matrix, v(p2.x, p2.y, p2.z))
    expect(a.z).toBeCloseTo(0, 6)
    expect(b.z).toBeCloseTo(0, 6)
    expect(apply(matrix, v(centroid.x, centroid.y, centroid.z)).z).toBeGreaterThan(0)
  })

  it('rejects collinear points', () => {
    const result = alignPlaneToXY(
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 },
      { x: 20, y: 0, z: 0 },
      { x: 5, y: 5, z: 5 },
      30,
    )
    expect(result.ok).toBe(false)
  })

  it('rejects points that are too close together', () => {
    const result = alignPlaneToXY(
      { x: 0, y: 0, z: 0 },
      { x: 0.00001, y: 0, z: 0 },
      { x: 0, y: 10, z: 1 },
      { x: 1, y: 1, z: 1 },
      100,
    )
    expect(result.ok).toBe(false)
  })
})

describe('alignLineToPlane', () => {
  const q1 = { x: 0, y: 0, z: 0 }
  const q2 = { x: 10, y: 10, z: 0 }

  it('aligns the line with X when the XZ plane is selected', () => {
    const result = alignLineToPlane(q1, q2, 'XZ', 30)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    const a = apply(result.matrix, v(q1.x, q1.y, q1.z))
    const b = apply(result.matrix, v(q2.x, q2.y, q2.z))
    expect(b.y - a.y).toBeCloseTo(0, 6)
    expect(Math.abs(result.angleDeg)).toBeCloseTo(45, 6)
    expect(a.distanceTo(b)).toBeCloseTo(Math.hypot(10, 10))
  })

  it('aligns the line with Y when the YZ plane is selected', () => {
    const result = alignLineToPlane(q1, q2, 'YZ', 30)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    const a = apply(result.matrix, v(q1.x, q1.y, q1.z))
    const b = apply(result.matrix, v(q2.x, q2.y, q2.z))
    expect(b.x - a.x).toBeCloseTo(0, 6)
    expect(result.angleDeg).toBeCloseTo(45, 6)
  })

  it('chooses the shortest rotation for a nearly opposite line', () => {
    const result = alignLineToPlane(
      { x: 0, y: 0, z: 0 },
      { x: -10, y: 1, z: 0 },
      'XZ',
      30,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(Math.abs(result.angleDeg)).toBeLessThan(10)
  })

  it('rejects points with no separation in XY', () => {
    const result = alignLineToPlane(
      { x: 1, y: 2, z: 0 },
      { x: 1, y: 2, z: 5 },
      'XZ',
      30,
    )
    expect(result.ok).toBe(false)
  })
})

describe('wrapHalfPi', () => {
  it('wraps into the shortest turn', () => {
    expect(wrapHalfPi(0)).toBeCloseTo(0)
    expect(wrapHalfPi(Math.PI / 2)).toBeCloseTo(Math.PI / 2)
    expect(wrapHalfPi(-Math.PI / 2)).toBeCloseTo(Math.PI / 2)
    expect(wrapHalfPi(Math.PI)).toBeCloseTo(0)
    expect(wrapHalfPi((3 * Math.PI) / 4)).toBeCloseTo(-Math.PI / 4)
  })
})
