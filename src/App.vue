<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import AppToolbar from './components/AppToolbar.vue'
import HelpOverlay from './components/HelpOverlay.vue'
import ProgressOverlay from './components/ProgressOverlay.vue'
import StepPanel from './components/StepPanel.vue'
import ToastStack from './components/ToastStack.vue'
import Viewport from './components/Viewport.vue'
import type { ScanViewer } from './viewer/ScanViewer'
import { useScanAlign } from './workflow/useScanAlign'
import { formatNumber } from './utils/format'

const viewerRef = shallowRef<ScanViewer | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const helpOpen = ref(false)
const dragActive = ref(false)
let dragDepth = 0

const {
  state,
  toasts,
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
} = useScanAlign(viewerRef)

const canReset = computed(() => state.hasModel && state.stage !== 'ready')

function openPicker(): void {
  if (state.busy) return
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

function onViewerReady(viewer: ScanViewer): void {
  viewerRef.value = viewer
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
    } else {
      undoLastPoint()
    }
    return
  }
  if (helpOpen.value || isTypingTarget(event.target)) return

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    undoLastPoint()
    return
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return

  if (event.key === 'r' || event.key === 'R') {
    fitView()
  } else if (event.key === 'o' || event.key === 'O') {
    openPicker()
  } else if (event.key === 'Delete') {
    clearActivePoints()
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
      :file-size="state.fileSize"
      :format="state.format"
      :stage-label="stageLabel(state.stage)"
      :can-reset="canReset"
      :busy="!!state.busy"
      @open="openPicker"
      @fit="fitView"
      @save="save"
      @reset="startOver"
      @help="helpOpen = true"
    />

    <div class="workspace">
      <StepPanel
        :stage="state.stage"
        :has-model="state.hasModel"
        :file-name="state.fileName"
        :triangle-count="state.triangleCount"
        :format="state.format"
        :source-size-label="sourceSizeLabel"
        :current-size-label="currentSizeLabel"
        :plane-points="state.planePoints"
        :yaw-points="state.yawPoints"
        :target-plane="state.targetPlane"
        :drop-to-zero="state.dropToZero"
        :plane-tilt="state.planeTilt"
        :yaw-angle="state.yawAngle"
        :busy="!!state.busy"
        @center="recenter"
        @align-plane="alignPlane"
        @clear-plane="clearPlanePoints"
        @remove-plane-point="removePlanePoint"
        @set-target-plane="setTargetPlane"
        @set-drop-to-zero="setDropToZero"
        @flip="flip"
        @redo-plane="startOver"
        @align-yaw="alignYaw"
        @clear-yaw="clearYawPoints"
        @remove-yaw-point="removeYawPoint"
        @redo-yaw="redoYaw"
        @save="save"
      />

      <main class="viewport-shell">
        <Viewport
          @ready="onViewerReady"
          @pick="handlePick"
          @hover="handleHover"
          @error="onViewerError"
        />
        <div v-if="state.hasModel" class="viewport-hud">
          Left drag orbit · Right drag pan · Wheel zoom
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
            <button type="button" class="btn btn-primary" @click="openPicker">Open STL</button>
          </div>
        </div>
        <div v-if="dragActive" class="drop-overlay">
          <div class="drop-card">Drop the STL to open it</div>
        </div>
      </main>
    </div>

    <footer class="statusbar">
      <span class="hint-text">{{ hint }}</span>
      <span class="status-right">
        <span v-if="isLargeModel" class="large-chip">Large scan</span>
        <span v-if="state.hover" class="coords">
          X {{ formatNumber(state.hover.x) }}
          <span class="sep">·</span>
          Y {{ formatNumber(state.hover.y) }}
          <span class="sep">·</span>
          Z {{ formatNumber(state.hover.z) }}
        </span>
        <span v-else class="coords dim">Surface: —</span>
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
