import { computed, reactive, ref, shallowRef, watch, type Ref } from 'vue'
import { Matrix4 } from 'three'
import { diagonalOf } from '../align/bounds'
import { alignPlaneToXY, dropPlaneToZero } from '../align/plane'
import { alignLineToPlane } from '../align/yaw'
import type { Vec3 } from '../align/types'
import { exportStlInWorker, parseStlInWorker } from '../geometry/api'
import type { ScanViewer } from '../viewer/ScanViewer'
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
import type { Stage, Toast, WorkflowState } from './types'

const LARGE_FILE_BYTES = 150 * 1024 * 1024

export function useScanAlign(viewer: Ref<ScanViewer | null>) {
  const state = reactive<WorkflowState>({
    stage: 'empty',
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
    planeTilt: null,
    yawAngle: null,
    busy: null,
    hover: null,
  })

  const rawPositions = shallowRef<Float32Array | null>(null)
  const toasts = ref<Toast[]>([])
  let nextToastId = 1
  let planeBase: number[] | null = null

  const pickEnabled = computed(() => {
    if (!state.hasModel || state.busy) return false
    if (state.stage === 'ready') return state.planePoints.length < 3
    if (state.stage === 'planeAligned') return state.yawPoints.length < 2
    return false
  })

  const hint = computed(() => {
    if (!state.hasModel) return 'Open an STL file or drop one here.'
    if (state.stage === 'ready') {
      return state.planePoints.length < 3
        ? `Click point ${state.planePoints.length + 1} of 3 on the face that should be flat.`
        : 'Press Align to apply the plane rotation.'
    }
    if (state.stage === 'planeAligned') {
      return state.yawPoints.length < 2
        ? `Click point ${state.yawPoints.length + 1} of 2 along a straight edge.`
        : 'Press Align to square the model up.'
    }
    return 'Aligned. Download the STL when ready.'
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

  watch(
    viewer,
    () => syncViewer(),
    { immediate: true },
  )

  watch(pickEnabled, (enabled) => {
    viewer.value?.setPickEnabled(enabled)
  })

  async function openFile(file: File): Promise<void> {
    if (state.busy) return
    if (!/\.stl$/i.test(file.name)) {
      notify('Choose an .stl file.', 'error')
      return
    }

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

      rawPositions.value = parsed.positions
      state.fileName = file.name
      state.fileSize = file.size
      state.triangleCount = parsed.triangleCount
      state.format = parsed.format
      state.sourceBounds = parsed.bounds
      state.currentBounds = parsed.bounds
      state.hasModel = true
      state.stage = 'ready'
      state.planePoints = []
      state.yawPoints = []
      state.planeTilt = null
      state.yawAngle = null
      state.targetPlane = 'XZ'
      state.dropToZero = false
      state.hover = null
      planeBase = null
      syncViewer()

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

  function handlePick(point: Vec3): void {
    if (!pickEnabled.value) return

    if (state.stage === 'ready') {
      state.planePoints = [...state.planePoints, point]
    } else if (state.stage === 'planeAligned') {
      state.yawPoints = [...state.yawPoints, point]
    } else {
      return
    }

    state.hover = point
    syncViewer()
  }

  function handleHover(point: Vec3 | null): void {
    state.hover = point
  }

  function removePlanePoint(index: number): void {
    if (state.stage !== 'ready') return
    state.planePoints = state.planePoints.filter((_, i) => i !== index)
    syncViewer()
  }

  function clearPlanePoints(): void {
    if (state.stage !== 'ready') return
    state.planePoints = []
    syncViewer()
  }

  function removeYawPoint(index: number): void {
    if (state.stage !== 'planeAligned') return
    state.yawPoints = state.yawPoints.filter((_, i) => i !== index)
    syncViewer()
  }

  function clearYawPoints(): void {
    if (state.stage !== 'planeAligned') return
    state.yawPoints = []
    syncViewer()
  }

  function undoLastPoint(): void {
    if (state.stage === 'ready') {
      if (state.planePoints.length > 0) {
        removePlanePoint(state.planePoints.length - 1)
      }
    } else if (state.stage === 'planeAligned') {
      if (state.yawPoints.length > 0) {
        removeYawPoint(state.yawPoints.length - 1)
      }
    }
  }

  function clearActivePoints(): void {
    if (state.stage === 'ready') {
      clearPlanePoints()
    } else if (state.stage === 'planeAligned') {
      clearYawPoints()
    }
  }

  function alignPlane(): void {
    const activeViewer = viewer.value
    if (!activeViewer || state.planePoints.length !== 3) return

    const [p1, p2, p3] = state.planePoints
    const diagonal = state.sourceBounds ? diagonalOf(state.sourceBounds) : 1
    const result = alignPlaneToXY(p1, p2, p3, activeViewer.getWorldCenter(), diagonal)

    if (!result.ok) {
      notify(result.error, 'error')
      return
    }

    const matrix = state.dropToZero ? dropPlaneToZero(result.matrix, p1) : result.matrix
    activeViewer.applyRotation(matrix)

    state.planeTilt = result.tiltDeg
    state.planePoints = []
    state.yawPoints = []
    state.yawAngle = null
    state.stage = 'planeAligned'
    planeBase = activeViewer.getTransformElements()

    syncViewer()
    updateCurrentBounds()
    notify(`Plane aligned — removed ${formatAngles(result.tiltDeg)} of tilt.`, 'success')
  }

  function alignYaw(): void {
    const activeViewer = viewer.value
    if (!activeViewer || state.yawPoints.length !== 2) return

    const [q1, q2] = state.yawPoints
    const diagonal = state.sourceBounds ? diagonalOf(state.sourceBounds) : 1
    const result = alignLineToPlane(q1, q2, state.targetPlane, diagonal)

    if (!result.ok) {
      notify(result.error, 'error')
      return
    }

    activeViewer.applyRotation(result.matrix)
    state.yawAngle = result.angleDeg
    state.yawPoints = []
    state.stage = 'yawAligned'

    syncViewer()
    updateCurrentBounds()
    notify(`Squared up — rotated ${formatAngles(Math.abs(result.angleDeg))} about Z.`, 'success')
  }

  function flip(): void {
    const activeViewer = viewer.value
    if (!activeViewer || !state.hasModel || state.stage === 'ready') return

    activeViewer.flip180()
    if (state.stage === 'planeAligned') {
      planeBase = activeViewer.getTransformElements()
    }
    updateCurrentBounds()
  }

  function recenter(): void {
    const activeViewer = viewer.value
    if (!activeViewer || !state.hasModel) return

    activeViewer.recenter()
    if (state.stage !== 'ready') {
      planeBase = activeViewer.getTransformElements()
    }
    updateCurrentBounds()
  }

  function redoYaw(): void {
    const activeViewer = viewer.value
    if (!activeViewer || !planeBase || state.stage !== 'yawAligned') return

    activeViewer.setTransform(new Matrix4().fromArray(planeBase))
    state.yawPoints = []
    state.yawAngle = null
    state.stage = 'planeAligned'
    syncViewer()
    updateCurrentBounds()
  }

  function startOver(): void {
    const activeViewer = viewer.value
    if (!activeViewer || !state.hasModel) return

    activeViewer.resetToCentered()
    state.planePoints = []
    state.yawPoints = []
    state.planeTilt = null
    state.yawAngle = null
    state.stage = 'ready'
    planeBase = null
    syncViewer()
    updateCurrentBounds()
  }

  async function save(): Promise<void> {
    const activeViewer = viewer.value
    const positions = rawPositions.value
    if (!activeViewer || !positions || state.busy) return

    state.busy = { label: 'Preparing STL', progress: null }
    try {
      const matrix = activeViewer.getTransformElements()
      const { buffer, triangleCount } = await exportStlInWorker(
        positions,
        matrix,
        (progress) => {
          state.busy = { label: phaseLabel(progress.phase), progress: progress.fraction }
        },
      )

      const blob = new Blob([buffer], { type: 'model/stl' })
      const fileName = alignedFileName(state.fileName)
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

  function setTargetPlane(plane: 'XZ' | 'YZ'): void {
    state.targetPlane = plane
  }

  function setDropToZero(value: boolean): void {
    state.dropToZero = value
  }

  function syncViewer(): void {
    const activeViewer = viewer.value
    if (!activeViewer) return

    activeViewer.setPickEnabled(pickEnabled.value)
    activeViewer.setPoints(
      [...state.planePoints, ...state.yawPoints],
      [
        ...PLANE_COLORS.slice(0, state.planePoints.length),
        ...YAW_COLORS.slice(0, state.yawPoints.length),
      ],
    )

    if (state.stage === 'ready') {
      activeViewer.setPreview(state.planePoints)
    } else if (state.stage === 'planeAligned') {
      activeViewer.setPreview(state.yawPoints)
    } else {
      activeViewer.setPreview([])
    }
  }

  function updateCurrentBounds(): void {
    state.currentBounds = viewer.value?.measureBounds() ?? null
  }

  function notify(message: string, tone: Toast['tone'] = 'info'): void {
    const id = nextToastId++
    toasts.value = [...toasts.value, { id, message, tone }]
    window.setTimeout(() => dismissToast(id), 6000)
  }

  function dismissToast(id: number): void {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  function stageLabel(stage: Stage): string {
    if (stage === 'empty') return 'No model'
    if (stage === 'ready') return 'Centered'
    if (stage === 'planeAligned') return 'Plane aligned'
    return 'Aligned'
  }

  return {
    state,
    toasts,
    pickEnabled,
    hint,
    isLargeModel,
    currentSizeLabel,
    sourceSizeLabel,
    openFile,
    handlePick,
    handleHover,
    removePlanePoint,
    clearPlanePoints,
    removeYawPoint,
    clearYawPoints,
    undoLastPoint,
    clearActivePoints,
    alignPlane,
    alignYaw,
    flip,
    recenter,
    redoYaw,
    startOver,
    save,
    setTargetPlane,
    setDropToZero,
    dismissToast,
    stageLabel,
    notify,
  }
}
