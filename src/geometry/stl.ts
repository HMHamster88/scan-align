import { boundsFromPositions } from '../align/bounds'
import type { Bounds3 } from '../align/types'
import type { StlFormat } from './types'

const BINARY_HEADER_BYTES = 84
const BYTES_PER_TRIANGLE = 50
const VERTEX_PATTERN = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g

export interface StlParse {
  positions: Float32Array
  triangleCount: number
  format: StlFormat
  bounds: Bounds3
}

export function parseStl(
  buffer: ArrayBuffer,
  onProgress?: (fraction: number) => void,
): StlParse {
  if (isBinaryStl(buffer)) {
    return parseBinaryStl(buffer, onProgress)
  }

  const head = new TextDecoder().decode(buffer.slice(0, Math.min(buffer.byteLength, 512)))
  if (/^\s*solid\b/i.test(head)) {
    return parseAsciiStl(buffer, onProgress)
  }

  throw new Error('Not a valid STL file: neither a binary nor an ASCII STL could be detected.')
}

export function isBinaryStl(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < BINARY_HEADER_BYTES) return false
  const count = new DataView(buffer).getUint32(80, true)
  if (count === 0) return false
  return BINARY_HEADER_BYTES + count * BYTES_PER_TRIANGLE === buffer.byteLength
}

function parseBinaryStl(buffer: ArrayBuffer, onProgress?: (fraction: number) => void): StlParse {
  const view = new DataView(buffer)
  const triangleCount = view.getUint32(80, true)
  if (triangleCount === 0) {
    throw new Error('The STL file contains no triangles.')
  }

  const positions = new Float32Array(triangleCount * 9)
  const progressStep = Math.max(25_000, Math.floor(triangleCount / 20))

  let out = 0
  for (let i = 0; i < triangleCount; i++) {
    const base = BINARY_HEADER_BYTES + i * BYTES_PER_TRIANGLE
    for (let v = 0; v < 3; v++) {
      const offset = base + 12 + v * 12
      positions[out++] = view.getFloat32(offset, true)
      positions[out++] = view.getFloat32(offset + 4, true)
      positions[out++] = view.getFloat32(offset + 8, true)
    }
    if (onProgress && i % progressStep === 0) {
      onProgress(i / triangleCount)
    }
  }
  onProgress?.(1)

  return finishParse(positions, 'binary')
}

function parseAsciiStl(buffer: ArrayBuffer, onProgress?: (fraction: number) => void): StlParse {
  const text = new TextDecoder().decode(buffer)
  const values: number[] = []

  for (const match of text.matchAll(VERTEX_PATTERN)) {
    const x = Number.parseFloat(match[1])
    const y = Number.parseFloat(match[2])
    const z = Number.parseFloat(match[3])
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      throw new Error(`Invalid vertex in ASCII STL: "${match[0]}".`)
    }
    values.push(x, y, z)
  }

  if (values.length === 0) {
    throw new Error('The ASCII STL contains no vertices.')
  }
  if (values.length % 9 !== 0) {
    throw new Error('The ASCII STL is incomplete: the vertex count is not a multiple of three.')
  }

  onProgress?.(1)
  return finishParse(new Float32Array(values), 'ascii')
}

function finishParse(positions: Float32Array, format: StlFormat): StlParse {
  return {
    positions,
    triangleCount: positions.length / 9,
    format,
    bounds: boundsFromPositions(positions),
  }
}

/**
 * Per-face normals expanded to one normal per vertex, matching a non-indexed
 * triangle soup. Degenerate triangles get a zero normal.
 */
export function computeFaceNormals(positions: Float32Array): Float32Array {
  const normals = new Float32Array(positions.length)

  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i]
    const ay = positions[i + 1]
    const az = positions[i + 2]
    const e1x = positions[i + 3] - ax
    const e1y = positions[i + 4] - ay
    const e1z = positions[i + 5] - az
    const e2x = positions[i + 6] - ax
    const e2y = positions[i + 7] - ay
    const e2z = positions[i + 8] - az

    let nx = e1y * e2z - e1z * e2y
    let ny = e1z * e2x - e1x * e2z
    let nz = e1x * e2y - e1y * e2x
    const length = Math.hypot(nx, ny, nz)

    if (length > 1e-12) {
      nx /= length
      ny /= length
      nz /= length
    } else {
      nx = 0
      ny = 0
      nz = 0
    }

    for (let v = 0; v < 3; v++) {
      const offset = i + v * 3
      normals[offset] = nx
      normals[offset + 1] = ny
      normals[offset + 2] = nz
    }
  }

  return normals
}

/**
 * Write a binary STL with a 4x4 column-major transform applied and facet normals
 * recomputed from the transformed vertices' winding.
 */
export function writeBinaryStl(
  positions: Float32Array,
  matrix: ArrayLike<number>,
  onProgress?: (fraction: number) => void,
): Uint8Array {
  const triangleCount = Math.floor(positions.length / 9)
  const bytes = new Uint8Array(BINARY_HEADER_BYTES + triangleCount * BYTES_PER_TRIANGLE)
  const view = new DataView(bytes.buffer)
  const header = new TextEncoder().encode('Binary STL - aligned by Scan Align')
  bytes.set(header.subarray(0, 80), 0)
  view.setUint32(80, triangleCount, true)

  const m = matrix
  const progressStep = Math.max(25_000, Math.floor(triangleCount / 20))

  for (let tri = 0; tri < triangleCount; tri++) {
    const src = tri * 9
    const dst = BINARY_HEADER_BYTES + tri * BYTES_PER_TRIANGLE

    const ax = m[0] * positions[src] + m[4] * positions[src + 1] + m[8] * positions[src + 2] + m[12]
    const ay = m[1] * positions[src] + m[5] * positions[src + 1] + m[9] * positions[src + 2] + m[13]
    const az = m[2] * positions[src] + m[6] * positions[src + 1] + m[10] * positions[src + 2] + m[14]

    const bx =
      m[0] * positions[src + 3] + m[4] * positions[src + 4] + m[8] * positions[src + 5] + m[12]
    const by =
      m[1] * positions[src + 3] + m[5] * positions[src + 4] + m[9] * positions[src + 5] + m[13]
    const bz =
      m[2] * positions[src + 3] + m[6] * positions[src + 4] + m[10] * positions[src + 5] + m[14]

    const cx =
      m[0] * positions[src + 6] + m[4] * positions[src + 7] + m[8] * positions[src + 8] + m[12]
    const cy =
      m[1] * positions[src + 6] + m[5] * positions[src + 7] + m[9] * positions[src + 8] + m[13]
    const cz =
      m[2] * positions[src + 6] + m[6] * positions[src + 7] + m[10] * positions[src + 8] + m[14]

    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay)
    let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
    let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    const length = Math.hypot(nx, ny, nz)
    if (length > 1e-12) {
      nx /= length
      ny /= length
      nz /= length
    } else {
      nx = 0
      ny = 0
      nz = 0
    }

    view.setFloat32(dst, nx, true)
    view.setFloat32(dst + 4, ny, true)
    view.setFloat32(dst + 8, nz, true)
    view.setFloat32(dst + 12, ax, true)
    view.setFloat32(dst + 16, ay, true)
    view.setFloat32(dst + 20, az, true)
    view.setFloat32(dst + 24, bx, true)
    view.setFloat32(dst + 28, by, true)
    view.setFloat32(dst + 32, bz, true)
    view.setFloat32(dst + 36, cx, true)
    view.setFloat32(dst + 40, cy, true)
    view.setFloat32(dst + 44, cz, true)

    if (onProgress && tri % progressStep === 0) {
      onProgress(tri / triangleCount)
    }
  }
  onProgress?.(1)

  return bytes
}
