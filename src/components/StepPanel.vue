<script setup lang="ts">
import { computed } from 'vue'
import type { SquarePlane, Vec3 } from '../align/types'
import type { Stage } from '../workflow/types'
import {
  PLANE_COLORS,
  YAW_COLORS,
  alignedFileName,
  formatAngles,
  formatCount,
} from '../utils/format'
import PointList from './PointList.vue'
import StepCard from './StepCard.vue'

const props = defineProps<{
  stage: Stage
  hasModel: boolean
  fileName: string
  triangleCount: number
  format: string | null
  sourceSizeLabel: string
  currentSizeLabel: string
  planePoints: Vec3[]
  yawPoints: Vec3[]
  targetPlane: SquarePlane
  dropToZero: boolean
  planeTilt: number | null
  yawAngle: number | null
  busy: boolean
}>()

const emit = defineEmits<{
  center: []
  'align-plane': []
  'clear-plane': []
  'remove-plane-point': [index: number]
  'set-target-plane': [plane: SquarePlane]
  'set-drop-to-zero': [value: boolean]
  flip: []
  'redo-plane': []
  'align-yaw': []
  'clear-yaw': []
  'remove-yaw-point': [index: number]
  'redo-yaw': []
  save: []
}>()

const centerState = computed(() => (props.hasModel ? 'done' : 'active'))
const planeState = computed(() => {
  if (!props.hasModel) return 'disabled'
  return props.stage === 'ready' ? 'active' : 'done'
})
const yawState = computed(() => {
  if (!props.hasModel || props.stage === 'ready') return 'disabled'
  return props.stage === 'planeAligned' ? 'active' : 'done'
})
const saveState = computed(() => (props.hasModel ? 'active' : 'disabled'))

const tiltText = computed(() =>
  props.planeTilt === null ? '—' : formatAngles(props.planeTilt),
)
const yawText = computed(() =>
  props.yawAngle === null ? '—' : formatAngles(Math.abs(props.yawAngle)),
)
const exportName = computed(() =>
  props.fileName ? alignedFileName(props.fileName) : 'aligned model',
)

function onDropToZero(event: Event): void {
  emit('set-drop-to-zero', (event.target as HTMLInputElement).checked)
}

function choosePlane(plane: SquarePlane): void {
  emit('set-target-plane', plane)
}
</script>

<template>
  <aside class="sidebar" aria-label="Alignment steps">
    <StepCard :index="1" title="Center model" :state="centerState">
      <div class="metric-row">
        <span>Original size</span>
        <strong>{{ sourceSizeLabel }}</strong>
      </div>
      <div v-if="hasModel" class="metric-row">
        <span>Current size</span>
        <strong>{{ currentSizeLabel }}</strong>
      </div>
      <p v-if="hasModel" class="model-line">
        {{ formatCount(triangleCount) }} triangles
        <span v-if="format">· {{ format.toUpperCase() }}</span>
      </p>
      <p v-else class="note">Open an STL file or drop one onto the viewport.</p>
      <div v-if="hasModel" class="row">
        <button type="button" class="btn" :disabled="busy" @click="emit('center')">
          Re-center
        </button>
      </div>
    </StepCard>

    <StepCard :index="2" title="Align to XY" :state="planeState">
      <template v-if="stage === 'ready'">
        <p class="note">
          Click 3 points on the face that should be flat. The model is rotated so those
          points become horizontal.
        </p>
        <PointList
          :points="planePoints"
          :start-index="1"
          :colors="PLANE_COLORS"
          :removable="true"
          empty-text="No points yet — click the model."
          @remove="emit('remove-plane-point', $event)"
        />
        <label class="check-row">
          <input
            type="checkbox"
            :checked="dropToZero"
            @change="onDropToZero"
          />
          <span>Place the picked plane at Z = 0</span>
        </label>
        <div class="row">
          <button
            type="button"
            class="btn btn-primary"
            :disabled="planePoints.length !== 3 || busy"
            @click="emit('align-plane')"
          >
            Align
          </button>
          <button
            type="button"
            class="btn btn-ghost"
            :disabled="planePoints.length === 0 || busy"
            @click="emit('clear-plane')"
          >
            Clear
          </button>
        </div>
      </template>

      <template v-else-if="stage !== 'empty'">
        <p class="note">
          Tilt removed: <strong class="accent-text">{{ tiltText }}</strong>
          <span v-if="dropToZero"> · picked plane at Z = 0</span>
        </p>
        <div class="row">
          <button
            v-if="stage === 'planeAligned'"
            type="button"
            class="btn"
            :disabled="busy"
            @click="emit('flip')"
          >
            Flip 180°
          </button>
          <button
            type="button"
            class="btn btn-ghost"
            :disabled="busy"
            @click="emit('redo-plane')"
          >
            Re-pick 3 points
          </button>
        </div>
      </template>
    </StepCard>

    <StepCard :index="3" title="Square up" :state="yawState">
      <template v-if="stage === 'planeAligned'">
        <p class="note">
          Click 2 points along a straight edge, then choose the plane that edge should be
          parallel to.
        </p>
        <div class="plane-choice">
          <label :class="{ selected: targetPlane === 'XZ' }">
            <input
              type="radio"
              name="target-plane"
              :checked="targetPlane === 'XZ'"
              @change="choosePlane('XZ')"
            />
            <span class="plane-name">XZ</span>
            <span class="plane-sub">edge along X</span>
          </label>
          <label :class="{ selected: targetPlane === 'YZ' }">
            <input
              type="radio"
              name="target-plane"
              :checked="targetPlane === 'YZ'"
              @change="choosePlane('YZ')"
            />
            <span class="plane-name">YZ</span>
            <span class="plane-sub">edge along Y</span>
          </label>
        </div>
        <PointList
          :points="yawPoints"
          :start-index="4"
          :colors="YAW_COLORS"
          :removable="true"
          empty-text="No edge points yet."
          @remove="emit('remove-yaw-point', $event)"
        />
        <div class="row">
          <button
            type="button"
            class="btn btn-primary"
            :disabled="yawPoints.length !== 2 || busy"
            @click="emit('align-yaw')"
          >
            Align
          </button>
          <button
            type="button"
            class="btn btn-ghost"
            :disabled="yawPoints.length === 0 || busy"
            @click="emit('clear-yaw')"
          >
            Clear
          </button>
        </div>
      </template>

      <template v-else-if="stage === 'yawAligned'">
        <p class="note">
          Rotated <strong class="accent-text">{{ yawText }}</strong> about Z.
        </p>
        <button
          type="button"
          class="btn btn-ghost"
          :disabled="busy"
          @click="emit('redo-yaw')"
        >
          Re-pick 2 points
        </button>
      </template>

      <p v-else class="note">Available after the XY alignment.</p>
    </StepCard>

    <StepCard :index="4" title="Save aligned model" :state="saveState">
      <p class="note">
        {{ hasModel ? exportName : 'Load a model to enable export.' }}
      </p>
      <p class="note">
        The current rotation is baked into a binary STL. The source file is never modified.
      </p>
      <button
        type="button"
        class="btn btn-primary"
        :disabled="!hasModel || busy"
        @click="emit('save')"
      >
        Download STL
      </button>
    </StepCard>
  </aside>
</template>
