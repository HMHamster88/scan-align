<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import AppToolbar from './components/AppToolbar.vue'
import AlignXYTool from './components/AlignXYTool.vue'
import AlignXZYZTool from './components/AlignXZYZTool.vue'
import CenterTool from './components/CenterTool.vue'
import HelpOverlay from './components/HelpOverlay.vue'
import ProgressOverlay from './components/ProgressOverlay.vue'
import RotateTool from './components/RotateTool.vue'
import SimplifyTool from './components/SimplifyTool.vue'
import ToastStack from './components/ToastStack.vue'
import ToolRail from './components/ToolRail.vue'
import TransformSummary from './components/TransformSummary.vue'
import TranslateTool from './components/TranslateTool.vue'
import Viewport from './components/Viewport.vue'
import type { ToolId } from './workflow/types'
import type { ProjectionMode, ScanViewer } from './viewer/ScanViewer'
import { useTools } from './workflow/useTools'
import { formatCount, formatNumber } from './utils/format'

const viewerRef = shallowRef<ScanViewer | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const helpOpen = ref(false)
const dragActive = ref(false)
const projection = ref<ProjectionMode>('perspective')
let dragDepth = 0

const {
  state,
  toasts,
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
  setCenterAxis,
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
  setDropToZero,
  setSnapRotate,
  setSnapTranslate,
  undo,
  redo,
  goToHistory,
  save,
  dismissToast,
  notify,
} = useTools(viewerRef)

const toolLabels: Record<ToolId, string> = {
  view: 'View',
  center: 'Center',
  alignXY: 'Align XY',
  alignXZYZ: 'Align XZ / YZ',
  rotate: 'Rotate',
  translate: 'Translate',
  simplify: 'Simplify',
}

const activeToolLabel = computed(() => toolLabels[state.activeTool])

const hudHint = computed(() => {
  switch (state.activeTool) {
    case 'view':
      return 'left drag orbit · right drag pan · wheel zoom'
    case 'center':
      return 'bounding-box center → world origin'
    case 'alignXY':
      return state.planePoints.length < 3
        ? `click point ${state.planePoints.length + 1} of 3`
        : '3 / 3 points · press Align'
    case 'alignXZYZ':
      return state.yawPoints.length < 2
        ? `click point ${state.yawPoints.length + 1} of 2`
        : '2 / 2 points · press Align'
    case 'rotate':
      return 'drag a ring · Shift snaps'
    case 'translate':
      return 'drag an axis or plane handle'
    case 'simplify':
      if (state.simplifyJob) return 'simplifying in the background · camera stays available'
      if (state.simplified) {
        return `${formatCount(state.displayedTriangles)} / ${formatCount(state.triangleCount)} tris`
      }
      return `target ${formatNumber(state.simplifyPercent, 1)}% · ${formatCount(simplifyTargetTriangles.value)} tris`
  }
})

function openPicker(): void {
  if (state.busy || state.simplifyJob) return
  fileInput.value?.click()
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void openFile(file)
}

function fitView(): void {
  viewerRef.value?.fitView()
}

function setProjection(mode: ProjectionMode): void {
  projection.value = mode
  viewerRef.value?.setProjection(mode)
}

function toggleProjection(): void {
  setProjection(projection.value === 'perspective' ? 'orthographic' : 'perspective')
}

function onViewerReady(viewer: ScanViewer): void {
  viewerRef.value = viewer
  viewer.setProjection(projection.value)
}

function onViewerError(message: string): void {
  notify(`3D view error: ${message}`, 'error')
}

function onDragEnter(event: DragEvent): void {
  if (!event.dataTransfer?.types.includes('Files')) return
  dragDepth++
  dragActive.value = true
}

function onDragLeave(event: DragEvent): void {
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0 || event.relatedTarget === null) {
    dragDepth = 0
    dragActive.value = false
  }
}

function onDrop(event: DragEvent): void {
  dragDepth = 0
  dragActive.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) void openFile(file)
}

function openTool(tool: ToolId): void {
  if (state.activeTool !== tool) selectTool(tool)
}

function isTypingTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element) return false
  return (
    element.tagName === 'INPUT' ||
    element.tagName === 'TEXTAREA' ||
    element.tagName === 'SELECT' ||
    element.isContentEditable
  )
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    if (helpOpen.value) {
      helpOpen.value = false
    } else if (
      (state.activeTool === 'alignXY' && state.planePoints.length > 0) ||
      (state.activeTool === 'alignXZYZ' && state.yawPoints.length > 0)
    ) {
      undoLastPoint()
    } else if (state.activeTool !== 'view') {
      closeTool()
    }
    return
  }
  if (helpOpen.value || isTypingTarget(event.target)) return

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    if (event.shiftKey) redo()
    else undo()
    return
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return

  switch (event.key.toLowerCase()) {
    case 'v':
      openTool('view')
      break
    case 'c':
      openTool('center')
      break
    case '1':
      openTool('alignXY')
      break
    case '2':
      openTool('alignXZYZ')
      break
    case '3':
      openTool('rotate')
      break
    case '4':
      openTool('translate')
      break
    case '5':
      openTool('simplify')
      break
    case 'r':
      fitView()
      break
    case 'o':
      openPicker()
      break
    case 'p':
      toggleProjection()
      break
    case 'delete':
      clearActivePoints()
      break
    default:
      break
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div
    class="app"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onDrop"
  >
    <AppToolbar
      :has-model="state.hasModel"
      :file-name="state.fileName"
      :triangle-count="state.triangleCount"
      :displayed-triangle-count="state.displayedTriangles"
      :simplified-percent="state.simplified ? state.simplifiedPercent : null"
      :file-size="state.fileSize"
      :format="state.format"
      :busy="!!state.busy || !!state.simplifyJob"
      :can-undo="canUndo"
      :can-redo="canRedo"
      @open="openPicker"
      @fit="fitView"
      @save="save"
      @undo="undo"
      @redo="redo"
      @help="helpOpen = true"
    />

    <div class="workspace">
      <div class="tool-dock">
        <ToolRail
          :active="state.activeTool"
          :disabled="!state.hasModel || !!state.busy || !!state.simplifyJob"
          @select="selectTool"
        />

        <TransformSummary
          v-if="state.activeTool === 'view'"
          :orientation="state.orientation"
          :position="state.position"
          :current-size-label="currentSizeLabel"
          :source-size-label="sourceSizeLabel"
          :history="state.history"
          :history-index="state.historyIndex"
          :can-undo="canUndo"
          :can-redo="canRedo"
          @reset="resetTransform"
          @goto="goToHistory"
          @undo="undo"
          @redo="redo"
        />

        <CenterTool
          v-else-if="state.activeTool === 'center'"
          :center-offset="state.centerOffset"
          :axes="state.centerAxes"
          :pivot="state.position"
          :busy="!!state.busy"
          @center="centerModel"
          @toggle-axis="setCenterAxis"
          @close="closeTool"
        />

        <AlignXYTool
          v-else-if="state.activeTool === 'alignXY'"
          :points="state.planePoints"
          :drop-to-zero="state.dropToZero"
          :plane-applied="state.planeApplied"
          :plane-tilt="state.planeTilt"
          :pivot="state.position"
          :busy="!!state.busy"
          @remove="removePoint"
          @clear="clearActivePoints"
          @align="alignPlane"
          @set-drop="setDropToZero"
          @flip="flip"
          @close="closeTool"
        />

        <AlignXZYZTool
          v-else-if="state.activeTool === 'alignXZYZ'"
          :points="state.yawPoints"
          :target-plane="state.targetPlane"
          :yaw-applied="state.yawApplied"
          :yaw-angle="state.yawAngle"
          :pivot="state.position"
          :busy="!!state.busy"
          @set-plane="setTargetPlane"
          @remove="removePoint"
          @clear="clearActivePoints"
          @align="alignYaw"
          @close="closeTool"
        />

        <RotateTool
          v-else-if="state.activeTool === 'rotate'"
          :orientation="state.orientation"
          :snap-rotate="state.snapRotate"
          :pivot="state.position"
          :busy="!!state.busy"
          @begin="beginNumericEdit"
          @preview="previewOrientation"
          @commit="commitNumericEdit"
          @reset="resetOrientation"
          @set-snap="setSnapRotate"
          @close="closeTool"
        />

        <TranslateTool
          v-else-if="state.activeTool === 'translate'"
          :position="state.position"
          :snap-translate="state.snapTranslate"
          :pivot="state.position"
          :busy="!!state.busy"
          @begin="beginNumericEdit"
          @preview="previewPivotPosition"
          @commit="commitNumericEdit"
          @reset="resetPivot"
          @set-snap="setSnapTranslate"
          @close="closeTool"
        />

        <SimplifyTool
          v-else-if="state.activeTool === 'simplify'"
          :source-triangles="state.triangleCount"
          :displayed-triangles="state.displayedTriangles"
          :source-bytes="state.fileSize"
          :displayed-bytes="displayedBytes"
          :simplified="state.simplified"
          :simplified-percent="state.simplifiedPercent"
          :mode="state.simplifyMode"
          :target-percent="state.simplifyPercent"
          :target-triangles="simplifyTargetTriangles"
          :job="state.simplifyJob"
          :last-ms="state.simplifyLastMs"
          :can-apply="canApplySimplify"
          :can-revert="canRevertSimplify"
          :pivot="state.position"
          :busy="!!state.busy"
          @set-mode="setSimplifyMode"
          @set-percent="setSimplifyPercent"
          @set-triangles="setSimplifyTriangles"
          @apply="applySimplification"
          @cancel="cancelSimplification"
          @revert="revertSimplification"
          @close="closeTool"
        />
      </div>

      <main class="viewport-shell">
        <Viewport
          @ready="onViewerReady"
          @pick="handlePick"
          @hover="handleHover"
          @error="onViewerError"
        />

        <div v-if="state.hasModel" class="viewport-hud">
          <span class="hud-dot" />
          <b>{{ activeToolLabel }}</b>
          <span class="hud-sep">·</span>
          {{ hudHint }}
        </div>

        <div
          v-if="state.hasModel"
          class="view-switch"
          role="group"
          aria-label="Projection"
        >
          <button
            type="button"
            :class="{ active: projection === 'perspective' }"
            @click="setProjection('perspective')"
          >
            Persp
          </button>
          <button
            type="button"
            :class="{ active: projection === 'orthographic' }"
            @click="setProjection('orthographic')"
          >
            Ortho
          </button>
        </div>

        <div v-if="!state.hasModel" class="empty-viewport">
          <div class="empty-card">
            <svg class="empty-mark" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 3.4 20.5 8v8L12 20.6 3.5 16V8L12 3.4Z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linejoin="round"
              />
              <path d="m3.8 8.2 8.2 4.6 8.2-4.6M12 12.8v7.4" fill="none"
                stroke="currentColor" stroke-width="1" stroke-linejoin="round" />
            </svg>
            <h2>No model loaded</h2>
            <p>Open an STL file, or drop one anywhere in this window.</p>
            <button type="button" class="btn primary" @click="openPicker">Open STL</button>
          </div>
        </div>

        <div v-if="dragActive" class="drop-overlay">
          <div class="drop-card">Drop the STL to open it</div>
        </div>
      </main>
    </div>

    <footer class="status">
      <span class="hint">{{ hint }}</span>
      <span class="right">
        <span v-if="isLargeModel" class="large-chip">Large scan</span>
        <span v-if="state.hover" class="coords">
          X {{ formatNumber(state.hover.x) }}
          <span class="sep">·</span>
          Y {{ formatNumber(state.hover.y) }}
          <span class="sep">·</span>
          Z {{ formatNumber(state.hover.z) }}
        </span>
        <span v-else class="coords dim">Surface: —</span>
        <span class="transform-chip" :title="transformLabel">{{ transformLabel }}</span>
      </span>
    </footer>

    <ProgressOverlay
      v-if="state.busy"
      :label="state.busy.label"
      :progress="state.busy.progress"
    />
    <HelpOverlay :open="helpOpen" @close="helpOpen = false" />
    <ToastStack :toasts="toasts" @dismiss="dismissToast" />

    <input
      ref="fileInput"
      type="file"
      accept=".stl,model/stl"
      aria-label="Open STL file"
      class="visually-hidden"
      @change="onFileChange"
    />
  </div>
</template>
