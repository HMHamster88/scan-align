import type { Matrix4 } from 'three'
import type { Bounds3 } from './types'

/** Axis-aligned bounds of a non-indexed triangle soup (9 floats per triangle). */
export function boundsFromPositions(positions: Float32Array): Bounds3 {
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity

  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]
    const y = positions[i + 1]
    const z = positions[i + 2]
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (z < minZ) minZ = z
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
    if (z > maxZ) maxZ = z
  }

  if (!Number.isFinite(minX)) {
    return {
      min: { x: 0, y: 0, z: 0 },
      max: { x: 0, y: 0, z: 0 },
      center: { x: 0, y: 0, z: 0 },
      size: { x: 0, y: 0, z: 0 },
    }
  }

  return makeBounds(minX, minY, minZ, maxX, maxY, maxZ)
}

/** Exact bounds of a triangle soup after a model-to-world matrix is applied. */
export function transformedBounds(positions: Float32Array, matrix: Matrix4): Bounds3 {
  const m = matrix.elements

  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity

  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]
    const y = positions[i + 1]
    const z = positions[i + 2]

    const wx = m[0] * x + m[4] * y + m[8] * z + m[12]
    const wy = m[1] * x + m[5] * y + m[9] * z + m[13]
    const wz = m[2] * x + m[6] * y + m[10] * z + m[14]

    if (wx < minX) minX = wx
    if (wy < minY) minY = wy
    if (wz < minZ) minZ = wz
    if (wx > maxX) maxX = wx
    if (wy > maxY) maxY = wy
    if (wz > maxZ) maxZ = wz
  }

  if (!Number.isFinite(minX)) {
    return {
      min: { x: 0, y: 0, z: 0 },
      max: { x: 0, y: 0, z: 0 },
      center: { x: 0, y: 0, z: 0 },
      size: { x: 0, y: 0, z: 0 },
    }
  }

  return makeBounds(minX, minY, minZ, maxX, maxY, maxZ)
}

export function diagonalOf(bounds: Bounds3): number {
  return Math.hypot(bounds.size.x, bounds.size.y, bounds.size.z)
}

function makeBounds(
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): Bounds3 {
  return {
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
    center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 },
    size: { x: maxX - minX, y: maxY - minY, z: maxZ - minZ },
  }
}
