import type { Bounds3 } from '../align/types'

export type StlFormat = 'binary' | 'ascii'

export interface SerializedBvh {
  version: number
  roots: ArrayBuffer[]
  index: Int32Array | Uint32Array | Uint16Array | null
  indirectBuffer: Uint32Array | Uint16Array | null
}

export interface ParsedGeometry {
  positions: Float32Array
  normals: Float32Array
  triangleCount: number
  format: StlFormat
  bounds: Bounds3
  bvh: SerializedBvh | null
}

export type WorkerPhase = 'parse' | 'weld' | 'simplify' | 'normals' | 'bvh' | 'write'

export interface ParseRequest {
  type: 'parse'
  id: number
  buffer: ArrayBuffer
}

export interface SimplifyRequest {
  type: 'simplify'
  id: number
  positions: Float32Array
  targetTriangles: number
}

export interface ExportRequest {
  type: 'export'
  id: number
  positions: Float32Array
  /** Column-major 4x4 matrix elements. */
  matrix: number[]
}

export type WorkerRequest = ParseRequest | SimplifyRequest | ExportRequest

export interface WorkerProgress {
  type: 'progress'
  id: number
  phase: WorkerPhase
  /** 0..1, or null when the step cannot estimate progress. */
  fraction: number | null
}

export interface WorkerParsed {
  type: 'parsed'
  id: number
  payload: ParsedGeometry
}

export interface WorkerSimplified {
  type: 'simplified'
  id: number
  payload: ParsedGeometry
}

export interface WorkerExported {
  type: 'exported'
  id: number
  buffer: ArrayBuffer
  triangleCount: number
}

export interface WorkerFailed {
  type: 'error'
  id: number
  message: string
}

export type WorkerResponse =
  | WorkerProgress
  | WorkerParsed
  | WorkerSimplified
  | WorkerExported
  | WorkerFailed
