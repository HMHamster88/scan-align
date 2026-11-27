import { Matrix4 } from 'three'
import type { AlignResult, SquarePlane, Vec3 } from './types'

/** Points closer than this fraction of the model diagonal are rejected. */
const MIN_EDGE = 1e-4

export interface YawAlignment {
  /** Rotation about +Z, in radians, already wrapped to the shortest turn. */
  matrix: Matrix4
  angleDeg: number
}

/**
 * Rotate about Z so the line through two picked points becomes parallel to an axis:
 * XZ target → parallel to X, YZ target → parallel to Y. The shortest rotation is used,
 * so the model never flips end-for-end.
 */
export function alignLineToPlane(
  q1: Vec3,
  q2: Vec3,
  plane: SquarePlane,
  modelDiagonal: number,
): AlignResult<YawAlignment> {
  const dx = q2.x - q1.x
  const dy = q2.y - q1.y
  const projectedLength = Math.hypot(dx, dy)
  const minEdge = Math.max(modelDiagonal, 1e-9) * MIN_EDGE

  if (projectedLength < minEdge) {
    return {
      ok: false,
      error: 'These points are too close when seen from above. Pick a longer edge.',
    }
  }

  const theta = Math.atan2(dy, dx)
  const raw = plane === 'XZ' ? -theta : Math.PI / 2 - theta
  const angle = wrapHalfPi(raw)

  return {
    ok: true,
    matrix: new Matrix4().makeRotationZ(angle),
    angleDeg: (angle * 180) / Math.PI,
  }
}

/** Wrap an angle to (-π/2, π/2] — the shortest turn for an undirected line. */
export function wrapHalfPi(raw: number): number {
  const twoPi = Math.PI * 2
  let angle = (((raw + Math.PI) % twoPi) + twoPi) % twoPi - Math.PI
  if (angle > Math.PI / 2) angle -= Math.PI
  if (angle <= -Math.PI / 2) angle += Math.PI
  return angle
}
