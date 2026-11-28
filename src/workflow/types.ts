import type { AxisSelection, Bounds3, SquarePlane, Vec3 } from '../align/types'
import type { StlFormat, WorkerPhase } from '../geometry/types'

export type ToolId =
  | 'view'
  | 'center'
  | 'alignXY'
  | 'alignXZYZ'
  | 'rotate'
  | 'translate'
  | 'simplify'

export interface BusyState {
  label: string
  /** 0..1, or null for an indeterminate step. */
  progress: number | null
}

export interface SimplifyJobState {
  phase: WorkerPhase
  fraction: number | null
  startedAt: number
}

export interface Toast {
  id: number
  message: string
  tone: 'info' | 'success' | 'error'
}

export interface HistoryViewEntry {
  label: string
}

export interface ToolsState {
  activeTool: ToolId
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
  snapRotate: boolean
  snapTranslate: boolean
  planeApplied: boolean
  yawApplied: boolean
  planeTilt: number | null
  yawAngle: number | null
  /** World position of the rotation pivot (the model center). */
  position: Vec3
  /** Absolute orientation in degrees, Euler XYZ. */
  orientation: Vec3
  /** Approximate current AABB center, used by the Center tool readout. */
  centerOffset: Vec3 | null
  /** Axes the Center tool moves toward the origin. */
  centerAxes: AxisSelection
  displayedTriangles: number
  simplified: boolean
  /** Achieved displayed/source ratio; 100 when full resolution. */
  simplifiedPercent: number
  simplifyMode: 'percent' | 'triangles'
  simplifyPercent: number
  simplifyTriangles: number
  simplifyJob: SimplifyJobState | null
  simplifyLastMs: number | null
  history: HistoryViewEntry[]
  historyIndex: number
  busy: BusyState | null
  hover: Vec3 | null
}
