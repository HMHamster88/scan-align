import { computed, reactive, ref, watch, type Ref } from 'vue'
import { Quaternion, Vector3 } from 'three'
import { diagonalOf } from '../align/bounds'
import { alignPlaneToXY } from '../align/plane'
import { alignLineToPlane } from '../align/yaw'
import type { AxisKey, Vec3 } from '../align/types'
import {
  exportStlInWorker,
  parseStlInWorker,
  simplifyInWorker,
  SimplifyCancelledError,
} from '../geometry/api'
import type { ScanViewer, PoseSnapshot } from '../viewer/ScanViewer'
import {
  PLANE_COLORS,
  YAW_COLORS,
  alignedFileName,
  formatAngles,
  formatBytes,
  formatCount,
  formatNumber,
  phaseLabel,
} from '../utils/format'
import { downloadBlob } from '../utils/download'
import type { Toast, ToolId, ToolsState } from './types'

const LARGE_FILE_BYTES = 150 * 1024 * 1024
const MAX_HISTORY = 60
const IDENTITY_QUATERNION = { x: 0, y: 0, z: 0, w: 1 }

interface PoseEntry {
  label: string
  pose: PoseSnapshot
  planeApplied: boolean
  yawApplied: boolean
  planeTilt: number | null
  yawAngle: number | null
}

export function useTools(viewer: Ref<ScanViewer | null>) {
  const state = reactive<ToolsState>({
    activeTool: 'view',
    hasModel: false,
    fileName: '',
    fileSize: 0,
    triangleCount: 0,
    format: null,
    sourceBounds: null,
    currentBounds: null,
    planePoints: [],
    yawPoints: [],
    targetPlane: 'XZ',
    dropToZero: false,
    snapRotate: true,
    snapTranslate: true,
    planeApplied: false,
    yawApplied: false,
    planeTilt: null,
    yawAngle: null,
    position: { x: 0, y: 0, z: 0 },
    orientation: { x: 0, y: 0, z: 0 },
    centerOffset: null,
    centerAxes: { x: true, y: true, z: true },
    displayedTriangles: 0,
    simplified: false,
    simplifiedPercent: 100,
    simplifyMode: 'percent',
    simplifyPercent: 10,
    simplifyTriangles: 1000,
    simplifyJob: null,
    simplifyLastMs: null,
    history: [],
    historyIndex: 0,
    busy: null,
    hover: null,
  })

  const toasts = ref<Toast[]>([])
  const poses: PoseEntry[] = []
  let nextToastId = 1
  let gizmoStartPose: PoseSnapshot | null = null
  let numericStartPose: PoseSnapshot | null = null
  let numericLabel = ''
  let simplifyCancel: (() => void) | null = null

  const pickEnabled = computed(() => {
    if (!state.hasModel || state.busy || state.simplifyJob) return false
    if (state.activeTool === 'alignXY') return state.planePoints.length < 3
    if (state.activeTool === 'alignXZYZ') return state.yawPoints.length < 2
    return false
  })

  const canUndo = computed(() => {
    if (state.planePoints.length > 0 || state.yawPoints.length > 0) return true
    return state.historyIndex > 0
  })

  const canRedo = computed(() => state.historyIndex < state.history.length - 1)

  const centerAxisLabels = computed(() => {
    const labels: string[] = []
    if (state.centerAxes.x) labels.push('X')
    if (state.centerAxes.y) labels.push('Y')
    if (state.centerAxes.z) labels.push('Z')
    return labels
  })

  const hint = computed(() => {
    if (!state.hasModel) return 'Open an STL file or drop one here.'
    switch (state.activeTool) {
      case 'view':
        return 'Pick a tool on the left. Left drag orbits, right drag pans, wheel zooms.'
      case 'center':
        return centerAxisLabels.value.length === 0
          ? 'Choose at least one axis to center.'
          : `Move the bounding-box center to the world origin (${centerAxisLabels.value.join(' / ')}).`
      case 'alignXY':
        return state.planePoints.length < 3
          ? `Click point ${state.planePoints.length + 1} of 3 on the face that should be flat.`
          : '3 points ready — press Align to XY.'
      case 'alignXZYZ':
        return state.yawPoints.length < 2
          ? `Click point ${state.yawPoints.length + 1} of 2 along a straight edge.`
          : '2 points ready — press Align edge.'
      case 'rotate':
        return 'Drag a ring, or type an absolute orientation that updates live.'
      case 'translate':
        return 'Drag an axis or plane handle, or type an absolute pivot position that updates live.'
      case 'simplify':
        if (state.simplifyJob) {
          return state.simplifyJob.phase === 'weld'
            ? 'Welding vertices for simplification…'
            : state.simplifyJob.phase === 'simplify'
              ? 'Simplifying the mesh…'
              : state.simplifyJob.phase === 'bvh'
                ? 'Building the picking index…'
                : 'Preparing the simplified mesh…'
        }
        if (state.simplified) {
          return `Displayed mesh: ${formatCount(state.displayedTriangles)} of ${formatCount(state.triangleCount)} triangles. Revert for full resolution.`
        }
        return 'Choose a target and apply. The viewport stays interactive while it runs.'
    }
  })

  const isLargeModel = computed(() => state.fileSize > LARGE_FILE_BYTES)

  const currentSizeLabel = computed(() => {
    const size = state.currentBounds?.size
    if (!size) return '—'
    return `${formatNumber(size.x)} × ${formatNumber(size.y)} × ${formatNumber(size.z)}`
  })

  const sourceSizeLabel = computed(() => {
    const size = state.sourceBounds?.size
    if (!size) return '—'
    return `${formatNumber(size.x)} × ${formatNumber(size.y)} × ${formatNumber(size.z)}`
  })

  const displayedBytes = computed(() =>
    state.simplified ? 84 + state.displayedTriangles * 50 : state.fileSize,
  )

  const simplifyTargetTriangles = computed(() => {
    const source = state.triangleCount
    if (source < 5) return 0
    const raw =
      state.simplifyMode === 'percent'
        ? Math.round((source * state.simplifyPercent) / 100)
        : Math.round(state.simplifyTriangles)
    return Math.max(4, Math.min(source - 1, raw))
  })

  const canApplySimplify = computed(
    () =>
      state.hasModel &&
      !state.simplifyJob &&
      !state.busy &&
      state.triangleCount > 4 &&
      simplifyTargetTriangles.value < state.triangleCount,
  )

  const canRevertSimplify = computed(() => state.simplified && !state.simplifyJob)

  const transformLabel = computed(() => {
    const o = state.orientation
    const p = state.position
    return `R ${formatNumber(o.x, 1)}° ${formatNumber(o.y, 1)}° ${formatNumber(o.z, 1)}° · T ${formatNumber(p.x)} ${formatNumber(p.y)} ${formatNumber(p.z)}`
  })

  watch(
    viewer,
    (activeViewer) => {
      if (!activeViewer) return
      activeViewer.onGizmoStart = () => {
        gizmoStartPose = activeViewer.getPose()
      }
      activeViewer.onGizmoChange = () => syncReadout()
      activeViewer.onGizmoEnd = () => commitGizmo()
      syncViewer()
      syncReadout()
    },
    { immediate: true },
  )

  watch(
    () => [state.snapRotate, state.snapTranslate] as const,
    ([rotate, translate]) => viewer.value?.setSnap(rotate, translate),
  )

  watch(pickEnabled, (enabled) => {
    viewer.value?.setPickEnabled(enabled)
  })

  async function openFile(file: File): Promise<void> {
    if (state.busy || state.simplifyJob) return
    if (!/\.stl$/i.test(file.name)) {
      notify('Choose an .stl file.', 'error')
      return
    }

    cancelNumericEdit()
    state.busy = { label: 'Reading file', progress: null }
    try {
      const buffer = await file.arrayBuffer()
      state.busy = { label: 'Reading triangles', progress: 0 }

      const parsed = await parseStlInWorker(buffer, (progress) => {
        state.busy = { label: phaseLabel(progress.phase), progress: progress.fraction }
      })

      const activeViewer = viewer.value
      if (!activeViewer) {
        throw new Error('The 3D view is not ready. Reload the page and try again.')
      }

      state.busy = { label: 'Preparing model', progress: null }
      activeViewer.load(parsed)

      state.fileName = file.name
      state.fileSize = file.size
      state.triangleCount = parsed.triangleCount
      state.displayedTriangles = parsed.triangleCount
      state.format = parsed.format
      state.sourceBounds = parsed.bounds
      state.currentBounds = parsed.bounds
      state.hasModel = true
      state.activeTool = 'view'
      state.planePoints = []
      state.yawPoints = []
      state.targetPlane = 'XZ'
      state.dropToZero = false
      state.planeApplied = false
      state.yawApplied = false
      state.planeTilt = null
      state.yawAngle = null
      state.hover = null
      state.simplified = false
      state.simplifiedPercent = 100
      state.simplifyMode = 'percent'
      state.simplifyPercent = 10
      state.simplifyTriangles = Math.max(4, Math.round(parsed.triangleCount * 0.1))
      state.simplifyJob = null
      state.simplifyLastMs = null

      resetHistory('Loaded')
      syncViewer()
      syncReadout()
      state.centerOffset = { x: 0, y: 0, z: 0 }

      if (file.size > LARGE_FILE_BYTES) {
        notify(
          `${formatBytes(file.size)} scan loaded. If the browser runs low on memory, try a smaller file.`,
          'info',
        )
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not read the STL file.', 'error')
    } finally {
      state.busy = null
    }
  }

  function selectTool(tool: ToolId): void {
    if (!state.hasModel && tool !== 'view') return
    if (state.simplifyJob && tool !== state.activeTool) return
    const next = state.activeTool === tool && tool !== 'view' ? 'view' : tool
    if (next === state.activeTool) return

    commitNumericEdit()
    state.activeTool = next
    resetPicks()
    syncViewer()
    syncReadout()
  }

  function closeTool(): void {
    selectTool('view')
  }

  function handlePick(point: Vec3): void {
    if (!pickEnabled.value) return

    if (state.activeTool === 'alignXY') {
      state.planePoints = [...state.planePoints, point]
    } else if (state.activeTool === 'alignXZYZ') {
      state.yawPoints = [...state.yawPoints, point]
    } else {
      return
    }

    state.hover = point
    syncPoints()
  }

  function handleHover(point: Vec3 | null): void {
    state.hover = point
  }

  function removePoint(index: number): void {
    if (state.activeTool === 'alignXY') {
      state.planePoints = state.planePoints.filter((_, i) => i !== index)
    } else if (state.activeTool === 'alignXZYZ') {
      state.yawPoints = state.yawPoints.filter((_, i) => i !== index)
    } else {
      return
    }
    syncPoints()
  }

  function clearActivePoints(): void {
    if (state.activeTool === 'alignXY') {
      state.planePoints = []
    } else if (state.activeTool === 'alignXZYZ') {
      state.yawPoints = []
    } else {
      return
    }
    syncPoints()
  }

  function undoLastPoint(): void {
    if (state.activeTool === 'alignXY' && state.planePoints.length > 0) {
      removePoint(state.planePoints.length - 1)
    } else if (state.activeTool === 'alignXZYZ' && state.yawPoints.length > 0) {
      removePoint(state.yawPoints.length - 1)
    }
  }

  function alignPlane(): void {
    const activeViewer = viewer.value
    if (!activeViewer || state.activeTool !== 'alignXY' || state.planePoints.length !== 3) return

    const [p1, p2, p3] = state.planePoints
    const diagonal = state.sourceBounds ? diagonalOf(state.sourceBounds) : 1
    const result = alignPlaneToXY(
      p1,
      p2,
      p3,
      activeViewer.getWorldCenter(),
      diagonal,
    )

    if (!result.ok) {
      notify(result.error, 'error')
      return
    }

    let translation: Vector3 | null = null
    if (state.dropToZero) {
      const pivot = activeViewer.getPivotPosition()
      const quaternion = new Quaternion().setFromRotationMatrix(result.matrix)
      const pivotVector = new Vector3(pivot.x, pivot.y, pivot.z)
      const rotatedPoint = new Vector3(p1.x, p1.y, p1.z)
        .sub(pivotVector)
        .applyQuaternion(quaternion)
        .add(pivotVector)
      translation = new Vector3(0, 0, -rotatedPoint.z)
    }

    activeViewer.applyAlignment(result.matrix, translation)
    state.planeApplied = true
    state.planeTilt = result.tiltDeg

    resetPicks()
    pushHistory('Align XY')
    updateCurrentBounds()
    syncReadout()
    notify(`Plane aligned — removed ${formatAngles(result.tiltDeg)} of tilt.`, 'success')
  }

  function alignYaw(): void {
    const activeViewer = viewer.value
    if (!activeViewer || state.activeTool !== 'alignXZYZ' || state.yawPoints.length !== 2) return

    const [q1, q2] = state.yawPoints
    const diagonal = state.sourceBounds ? diagonalOf(state.sourceBounds) : 1
    const result = alignLineToPlane(q1, q2, state.targetPlane, diagonal)

    if (!result.ok) {
      notify(result.error, 'error')
      return
    }

    activeViewer.applyAlignment(result.matrix, null)
    state.yawApplied = true
    state.yawAngle = result.angleDeg

    resetPicks()
    pushHistory('Align XZ / YZ')
    updateCurrentBounds()
    syncReadout()
    notify(`Squared up — rotated ${formatAngles(Math.abs(result.angleDeg))} about Z.`, 'success')
  }

  function flip(): void {
    const activeViewer = viewer.value
    if (!activeViewer || !state.planeApplied) return

    activeViewer.flip180()
    resetPicks()
    pushHistory('Flip 180°')
    updateCurrentBounds()
    syncReadout()
  }

  function centerModel(): void {
    const activeViewer = viewer.value
    if (!activeViewer || !state.hasModel) return

    const axes = { ...state.centerAxes }
    const labels: string[] = []
    if (axes.x) labels.push('X')
    if (axes.y) labels.push('Y')
    if (axes.z) labels.push('Z')
    if (labels.length === 0) {
      notify('Choose at least one axis to center.', 'info')
      return
    }

    const before = activeViewer.getPivotPosition()
    activeViewer.centerBounds(axes)
    const after = activeViewer.getPivotPosition()
    const moved =
      (axes.x && Math.abs(after.x - before.x) >= 1e-9) ||
      (axes.y && Math.abs(after.y - before.y) >= 1e-9) ||
      (axes.z && Math.abs(after.z - before.z) >= 1e-9)
    if (!moved) {
      notify(
        labels.length === 3
          ? 'The bounding-box center is already at the origin.'
          : `The bounding-box center is already at ${labels.join('/')} = 0.`,
        'info',
      )
      return
    }

    resetPicks()
    pushHistory(labels.length === 3 ? 'Center' : `Center ${labels.join('/')}`)
    updateCurrentBounds()
    syncReadout()
  }

  function setSimplifyMode(mode: 'percent' | 'triangles'): void {
    if (mode === state.simplifyMode) return
    if (mode === 'triangles') {
      state.simplifyTriangles = simplifyTargetTriangles.value
    } else if (state.triangleCount > 0) {
      state.simplifyPercent = (state.simplifyTriangles / state.triangleCount) * 100
    }
    state.simplifyMode = mode
  }

  function setSimplifyPercent(value: number): void {
    if (state.triangleCount < 5 || !Number.isFinite(value)) return
    const percent = Math.min(99, Math.max(0.5, value))
    state.simplifyPercent = percent
    state.simplifyTriangles = Math.max(
      4,
      Math.min(state.triangleCount - 1, Math.round((state.triangleCount * percent) / 100)),
    )
  }

  function setSimplifyTriangles(value: number): void {
    if (state.triangleCount < 5 || !Number.isFinite(value)) return
    const target = Math.max(4, Math.min(state.triangleCount - 1, Math.round(value)))
    state.simplifyTriangles = target
    state.simplifyPercent = (target / state.triangleCount) * 100
  }

  async function applySimplification(): Promise<void> {
    const activeViewer = viewer.value
    if (!activeViewer || !state.hasModel || state.simplifyJob || !canApplySimplify.value) return

    const sourcePositions = activeViewer.getOriginalPositions()
    if (!sourcePositions) return

    const sourceTriangles = state.triangleCount
    const targetTriangles = simplifyTargetTriangles.value
    const startedAt = Date.now()
    state.simplifyJob = { phase: 'weld', fraction: null, startedAt }

    const job = simplifyInWorker(sourcePositions, targetTriangles, (progress) => {
      if (!state.simplifyJob) return
      state.simplifyJob = {
        phase: progress.phase,
        fraction: progress.fraction,
        startedAt,
      }
    })
    simplifyCancel = job.cancel

    try {
      const simplified = await job.promise
      const elapsed = Date.now() - startedAt
      activeViewer.showSimplified(simplified)
      state.displayedTriangles = simplified.triangleCount
      state.simplified = true
      state.simplifiedPercent =
        sourceTriangles > 0 ? (simplified.triangleCount / sourceTriangles) * 100 : 100
      state.simplifyLastMs = elapsed

      resetPicks()
      updateCurrentBounds()
      syncReadout()
      notify(
        `Simplified to ${formatCount(simplified.triangleCount)} triangles ` +
          `(${formatNumber(state.simplifiedPercent, 1)}%) in ${(elapsed / 1000).toFixed(1)} s.`,
        'success',
      )
    } catch (error) {
      if (!(error instanceof SimplifyCancelledError)) {
        notify(
          error instanceof Error ? error.message : 'Simplification failed.',
          'error',
        )
      }
    } finally {
      state.simplifyJob = null
      simplifyCancel = null
    }
  }

  function cancelSimplification(): void {
    if (!simplifyCancel) return
    const cancel = simplifyCancel
    simplifyCancel = null
    state.simplifyJob = null
    cancel()
    notify('Simplification cancelled.', 'info')
  }

  function revertSimplification(): void {
    const activeViewer = viewer.value
    if (!activeViewer || !state.simplified || state.simplifyJob) return

    activeViewer.showOriginal()
    state.simplified = false
    state.simplifiedPercent = 100
    state.displayedTriangles = state.triangleCount
    state.simplifyLastMs = null
    resetPicks()
    updateCurrentBounds()
    syncReadout()
    notify('Full-resolution mesh restored.', 'info')
  }

  function beginNumericEdit(label: string): void {
    if (numericStartPose || !viewer.value) return
    numericStartPose = viewer.value.getPose()
    numericLabel = label
  }

  function previewOrientation(degrees: Vec3): void {
    const activeViewer = viewer.value
    if (!activeViewer) return
    beginNumericEdit('Set orientation')
    activeViewer.setOrientationDegrees(degrees)
    syncReadout()
  }

  function previewPivotPosition(position: Vec3): void {
    const activeViewer = viewer.value
    if (!activeViewer) return
    beginNumericEdit('Set position')
    activeViewer.setPivotPosition(position)
    syncReadout()
  }

  function commitNumericEdit(): void {
    const activeViewer = viewer.value
    if (!activeViewer || !numericStartPose) return
    const start = numericStartPose
    const label = numericLabel || 'Set pose'
    numericStartPose = null
    numericLabel = ''

    if (samePose(start, activeViewer.getPose())) {
      syncReadout()
      return
    }
    pushHistory(label)
    updateCurrentBounds()
    syncReadout()
  }

  function cancelNumericEdit(): void {
    numericStartPose = null
    numericLabel = ''
  }

  function resetOrientation(): void {
    const activeViewer = viewer.value
    if (!activeViewer) return
    const current = activeViewer.getOrientationDegrees()
    if (
      Math.abs(current.x) < 1e-6 &&
      Math.abs(current.y) < 1e-6 &&
      Math.abs(current.z) < 1e-6
    ) {
      return
    }
    activeViewer.resetOrientation()
    resetPicks()
    pushHistory('Reset orientation')
    updateCurrentBounds()
    syncReadout()
  }

  function resetPivot(): void {
    const activeViewer = viewer.value
    if (!activeViewer) return
    const current = activeViewer.getPivotPosition()
    if (Math.hypot(current.x, current.y, current.z) < 1e-9) {
      return
    }
    activeViewer.resetPivot()
    resetPicks()
    pushHistory('Reset pivot position')
    updateCurrentBounds()
    syncReadout()
  }

  function resetTransform(): void {
    const activeViewer = viewer.value
    if (!activeViewer) return
    activeViewer.setPose({ position: { x: 0, y: 0, z: 0 }, quaternion: { ...IDENTITY_QUATERNION } })
    state.planeApplied = false
    state.yawApplied = false
    state.planeTilt = null
    state.yawAngle = null
    resetPicks()
    pushHistory('Reset transform')
    updateCurrentBounds()
    syncReadout()
  }

  function setTargetPlane(plane: 'XZ' | 'YZ'): void {
    state.targetPlane = plane
  }

  function setCenterAxis(axis: AxisKey, enabled: boolean): void {
    state.centerAxes[axis] = enabled
  }

  function setDropToZero(value: boolean): void {
    state.dropToZero = value
  }

  function setSnapRotate(value: boolean): void {
    state.snapRotate = value
  }

  function setSnapTranslate(value: boolean): void {
    state.snapTranslate = value
  }

  function undo(): void {
    if (state.activeTool === 'alignXY' && state.planePoints.length > 0) {
      removePoint(state.planePoints.length - 1)
      return
    }
    if (state.activeTool === 'alignXZYZ' && state.yawPoints.length > 0) {
      removePoint(state.yawPoints.length - 1)
      return
    }
    if (state.historyIndex <= 0) return
    restoreHistory(state.historyIndex - 1)
  }

  function redo(): void {
    if (state.historyIndex >= poses.length - 1) return
    restoreHistory(state.historyIndex + 1)
  }

  function goToHistory(index: number): void {
    if (index === state.historyIndex || index < 0 || index >= poses.length) return
    restoreHistory(index)
  }

  function commitGizmo(): void {
    const activeViewer = viewer.value
    if (!activeViewer) return
    const start = gizmoStartPose
    gizmoStartPose = null
    const end = activeViewer.getPose()
    if (!start || samePose(start, end)) {
      syncReadout()
      return
    }

    resetPicks()
    pushHistory(state.activeTool === 'rotate' ? 'Rotate' : 'Translate')
    updateCurrentBounds()
    syncReadout()
  }

  async function save(): Promise<void> {
    const activeViewer = viewer.value
    const positions = activeViewer?.getActivePositions() ?? null
    if (!activeViewer || !positions || state.busy || state.simplifyJob) return

    state.busy = { label: 'Preparing STL', progress: null }
    try {
      const matrix = activeViewer.getTransformElements()
      const { buffer, triangleCount } = await exportStlInWorker(positions, matrix, (progress) => {
        state.busy = { label: phaseLabel(progress.phase), progress: progress.fraction }
      })

      const blob = new Blob([buffer], { type: 'model/stl' })
      const fileName = alignedFileName(
        state.fileName,
        state.simplified ? state.simplifiedPercent : null,
      )
      downloadBlob(blob, fileName)
      notify(
        `${fileName} saved — ${formatCount(triangleCount)} triangles, ${formatBytes(blob.size)}.`,
        'success',
      )
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the STL.', 'error')
    } finally {
      state.busy = null
    }
  }

  function syncViewer(): void {
    const activeViewer = viewer.value
    if (!activeViewer) return

    activeViewer.setGizmoMode(
      state.activeTool === 'rotate' || state.activeTool === 'translate'
        ? state.activeTool
        : null,
    )
    activeViewer.setSnap(state.snapRotate, state.snapTranslate)
    syncPoints()
  }

  function syncPoints(): void {
    const activeViewer = viewer.value
    if (!activeViewer) return

    if (state.activeTool === 'alignXY') {
      activeViewer.setPoints(state.planePoints, [...PLANE_COLORS])
      activeViewer.setPreview(state.planePoints)
    } else if (state.activeTool === 'alignXZYZ') {
      activeViewer.setPoints(state.yawPoints, [...YAW_COLORS])
      activeViewer.setPreview(state.yawPoints)
    } else {
      activeViewer.setPoints([], [])
      activeViewer.setPreview([])
    }
    activeViewer.setPickEnabled(pickEnabled.value)
  }

  function syncReadout(): void {
    const activeViewer = viewer.value
    if (!activeViewer || !state.hasModel) return
    state.position = activeViewer.getPivotPosition()
    state.orientation = activeViewer.getOrientationDegrees()
    state.centerOffset =
      state.activeTool === 'center'
        ? (activeViewer.measureBounds()?.center ?? activeViewer.getWorldCenter())
        : activeViewer.getWorldCenter()
  }

  function updateCurrentBounds(): void {
    state.currentBounds = viewer.value?.measureBounds() ?? null
  }

  function resetPicks(): void {
    state.planePoints = []
    state.yawPoints = []
    syncPoints()
  }

  function pushHistory(label: string): void {
    const activeViewer = viewer.value
    if (!activeViewer) return
    const entry: PoseEntry = {
      label,
      pose: activeViewer.getPose(),
      planeApplied: state.planeApplied,
      yawApplied: state.yawApplied,
      planeTilt: state.planeTilt,
      yawAngle: state.yawAngle,
    }
    poses.splice(state.historyIndex + 1)
    poses.push(entry)
    while (poses.length > MAX_HISTORY) {
      poses.shift()
    }
    state.historyIndex = poses.length - 1
    syncHistoryView()
  }

  function resetHistory(label: string): void {
    const activeViewer = viewer.value
    if (!activeViewer) return
    poses.length = 0
    poses.push({
      label,
      pose: activeViewer.getPose(),
      planeApplied: false,
      yawApplied: false,
      planeTilt: null,
      yawAngle: null,
    })
    state.historyIndex = 0
    syncHistoryView()
  }

  function restoreHistory(index: number): void {
    const activeViewer = viewer.value
    const entry = poses[index]
    if (!activeViewer || !entry) return

    activeViewer.setPose(entry.pose)
    state.historyIndex = index
    state.planeApplied = entry.planeApplied
    state.yawApplied = entry.yawApplied
    state.planeTilt = entry.planeTilt
    state.yawAngle = entry.yawAngle
    resetPicks()
    syncHistoryView()
    syncReadout()
    updateCurrentBounds()
  }

  function syncHistoryView(): void {
    state.history = poses.map((entry) => ({ label: entry.label }))
  }

  function notify(message: string, tone: Toast['tone'] = 'info'): void {
    const id = nextToastId++
    toasts.value = [...toasts.value, { id, message, tone }]
    window.setTimeout(() => dismissToast(id), 6000)
  }

  function dismissToast(id: number): void {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  return {
    state,
    toasts,
    pickEnabled,
    canUndo,
    canRedo,
    hint,
    isLargeModel,
    currentSizeLabel,
    sourceSizeLabel,
    transformLabel,
    displayedBytes,
    simplifyTargetTriangles,
    canApplySimplify,
    canRevertSimplify,
    openFile,
    selectTool,
    closeTool,
    handlePick,
    handleHover,
    removePoint,
    clearActivePoints,
    undoLastPoint,
    alignPlane,
    alignYaw,
    flip,
    centerModel,
    beginNumericEdit,
    previewOrientation,
    previewPivotPosition,
    commitNumericEdit,
    resetOrientation,
    resetPivot,
    resetTransform,
    setSimplifyMode,
    setSimplifyPercent,
    setSimplifyTriangles,
    applySimplification,
    cancelSimplification,
    revertSimplification,
    setTargetPlane,
    setCenterAxis,
    setDropToZero,
    setSnapRotate,
    setSnapTranslate,
    undo,
    redo,
    goToHistory,
    save,
    dismissToast,
    notify,
  }
}

function samePose(a: PoseSnapshot, b: PoseSnapshot): boolean {
  const dp =
    Math.abs(a.position.x - b.position.x) +
    Math.abs(a.position.y - b.position.y) +
    Math.abs(a.position.z - b.position.z)
  if (dp > 1e-8) return false

  const dot =
    a.quaternion.x * b.quaternion.x +
    a.quaternion.y * b.quaternion.y +
    a.quaternion.z * b.quaternion.z +
    a.quaternion.w * b.quaternion.w
  return Math.abs(Math.abs(dot) - 1) < 1e-7
}
