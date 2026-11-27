<script setup lang="ts">
import type { SquarePlane, Vec3 } from '../align/types'
import { YAW_COLORS, formatAngles } from '../utils/format'
import PointList from './PointList.vue'
import ToolPanel from './ToolPanel.vue'

defineProps<{
  points: Vec3[]
  targetPlane: SquarePlane
  yawApplied: boolean
  yawAngle: number | null
  pivot: Vec3
  busy: boolean
}>()

const emit = defineEmits<{
  close: []
  setPlane: [plane: SquarePlane]
  remove: [index: number]
  clear: []
  align: []
}>()
</script>

<template>
  <ToolPanel title="Align XZ / YZ" icon="alignXZYZ" :pivot="pivot" @close="emit('close')">
    <p class="lead">
      Pick <strong>2 points</strong> along a straight edge, then choose which plane that
      edge should align to.
    </p>

    <div class="segmented">
      <button
        type="button"
        :class="{ active: targetPlane === 'XZ' }"
        @click="emit('setPlane', 'XZ')"
      >
        XZ <small>edge → X</small>
      </button>
      <button
        type="button"
        :class="{ active: targetPlane === 'YZ' }"
        @click="emit('setPlane', 'YZ')"
      >
        YZ <small>edge → Y</small>
      </button>
    </div>

    <div class="points-count">
      <span>Edge points</span>
      <span class="pill">{{ points.length }} / 2</span>
    </div>
    <PointList
      :points="points"
      :start-index="4"
      :colors="YAW_COLORS"
      :removable="true"
      empty-text="No edge points yet."
      @remove="emit('remove', $event)"
    />

    <div class="hint-row">
      <span>Rotation is about the Z axis</span>
      <button type="button" class="link" :disabled="points.length === 0" @click="emit('clear')">
        Clear
      </button>
    </div>

    <button
      type="button"
      class="btn primary wide"
      :disabled="points.length !== 2 || busy"
      @click="emit('align')"
    >
      Align edge
    </button>

    <template v-if="yawApplied">
      <div class="divider-line" />
      <div class="success-line">
        <span class="tick">✓</span>
        Last rotation {{ yawAngle === null ? '—' : formatAngles(Math.abs(yawAngle)) }} about Z
      </div>
    </template>

    <p class="note">
      The model stays flat; only its rotation around Z changes. The shortest turn is used.
      XZ makes the edge parallel to X, YZ to Y.
    </p>
  </ToolPanel>
</template>
