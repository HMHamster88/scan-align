import type { Bounds3, SquarePlane, Vec3 } from '../align/types'
import type { StlFormat } from '../geometry/types'

export type Stage = 'empty' | 'ready' | 'planeAligned' | 'yawAligned'

export interface BusyState {
  label: string
  /** 0..1, or null for an indeterminate step. */
  progress: number | null
}

export interface Toast {
  id: number
  message: string
  tone: 'info' | 'success' | 'error'
}

export interface WorkflowState {
  stage: Stage
  hasModel: boolean
  fileName: string
  fileSize: number
  triangleCount: number
  format: StlFormat | null
  sourceBounds: Bounds3 | null
  currentBounds: Bounds3 | null
  planePoints: Vec3[]
  yawPoints: Vec3[]
  targetPlane: SquarePlane
  dropToZero: boolean
  planeTilt: number | null
  yawAngle: number | null
  busy: BusyState | null
  hover: Vec3 | null
}
