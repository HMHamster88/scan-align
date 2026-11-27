import { Matrix4, Quaternion, Vector3 } from 'three'
import type { AlignResult, Vec3 } from './types'

/** Minimum sine of the angle between the two pick edges. */
const MIN_SIN = 0.02
/** Points closer than this fraction of the model diagonal are rejected. */
const MIN_EDGE = 1e-4

export interface PlaneAlignment {
  /** Rotation that maps the picked plane normal to +Z. */
  matrix: Matrix4
  /** Angle between the picked plane and XY, in degrees (0–90). */
  tiltDeg: number
}

/**
 * Rotate a model so the plane through three picked points becomes parallel to XY.
 * The normal is flipped when needed so the bulk of the model ends up above the plane.
 */
export function alignPlaneToXY(
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  modelCentroid: Vec3,
  modelDiagonal: number,
): AlignResult<PlaneAlignment> {
  const a = new Vector3(p1.x, p1.y, p1.z)
  const b = new Vector3(p2.x, p2.y, p2.z)
  const c = new Vector3(p3.x, p3.y, p3.z)

  const ab = b.clone().sub(a)
  const ac = c.clone().sub(a)
  const bc = c.clone().sub(b)

  const scale = Math.max(modelDiagonal, ab.length(), ac.length(), bc.length(), 1e-9)
  const minEdge = scale * MIN_EDGE

  if (ab.length() < minEdge || ac.length() < minEdge || bc.length() < minEdge) {
    return { ok: false, error: 'Pick points that are farther apart.' }
  }

  const cross = ab.clone().cross(ac)
  const crossLength = cross.length()
  if (crossLength < MIN_SIN * ab.length() * ac.length()) {
    return { ok: false, error: 'The three points are almost collinear. Pick a wider triangle.' }
  }

  const normal = cross.divideScalar(crossLength)
  const side = normal.dot(new Vector3(modelCentroid.x, modelCentroid.y, modelCentroid.z).sub(a))
  if (side < 0) {
    normal.negate()
  }

  const quaternion = new Quaternion().setFromUnitVectors(normal, new Vector3(0, 0, 1))
  const matrix = new Matrix4().makeRotationFromQuaternion(quaternion)
  // Inclination of the picked plane relative to XY, independent of which side
  // the normal points to. The applied rotation may be larger (it can flip the
  // model so the bulk of it sits above the plane).
  const tiltDeg = (Math.acos(Math.min(1, Math.abs(normal.z))) * 180) / Math.PI

  return { ok: true, matrix, tiltDeg }
}

/**
 * Apply the plane rotation and then translate so the picked plane lies exactly at Z = 0.
 * Returns a new matrix; the input is not modified.
 */
export function dropPlaneToZero(rotation: Matrix4, pointOnPlane: Vec3): Matrix4 {
  const z = new Vector3(pointOnPlane.x, pointOnPlane.y, pointOnPlane.z).applyMatrix4(rotation).z
  return new Matrix4().makeTranslation(0, 0, -z).multiply(rotation)
}
