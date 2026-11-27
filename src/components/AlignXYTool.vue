<script setup lang="ts">
import type { Vec3 } from '../align/types'
import { PLANE_COLORS, formatAngles } from '../utils/format'
import PointList from './PointList.vue'
import ToolPanel from './ToolPanel.vue'

defineProps<{
  points: Vec3[]
  dropToZero: boolean
  planeApplied: boolean
  planeTilt: number | null
  pivot: Vec3
  busy: boolean
}>()

const emit = defineEmits<{
  close: []
  remove: [index: number]
  clear: []
  align: []
  setDrop: [value: boolean]
  flip: []
}>()

function onDrop(event: Event): void {
  emit('setDrop', (event.target as HTMLInputElement).checked)
}
</script>

<template>
  <ToolPanel title="Align XY" icon="alignXY" :pivot="pivot" @close="emit('close')">
    <p class="lead">
      Click <strong>3 points</strong> on the face that should become horizontal.
      Pick them well apart and use point snapping only as a guide.
    </p>

    <div class="points-count">
      <span>Reference points</span>
      <span class="pill">{{ points.length }} / 3</span>
    </div>
    <PointList
      :points="points"
      :start-index="1"
      :colors="PLANE_COLORS"
      :removable="true"
      empty-text="No points yet — click the model."
      @remove="emit('remove', $event)"
    />

    <div class="hint-row">
      <span>3 points define the plane</span>
      <button type="button" class="link" :disabled="points.length === 0" @click="emit('clear')">
        Clear
      </button>
    </div>

    <label class="check">
      <input type="checkbox" :checked="dropToZero" @change="onDrop" />
      <span>Place the picked plane at Z = 0</span>
    </label>

    <button
      type="button"
      class="btn primary wide"
      :disabled="points.length !== 3 || busy"
      @click="emit('align')"
    >
      Align to XY
    </button>

    <template v-if="planeApplied">
      <div class="divider-line" />
      <div class="success-line">
        <span class="tick">✓</span>
        Last alignment removed {{ planeTilt === null ? '—' : formatAngles(planeTilt) }} of tilt
      </div>
      <button type="button" class="btn ghost wide" :disabled="busy" @click="emit('flip')">
        Flip 180°
      </button>
    </template>

    <p class="note">
      The body is placed above the plane. Use Flip 180° after aligning if the part ends up
      upside down. The picked points stay visible until the alignment is applied.
    </p>
  </ToolPanel>
</template>
