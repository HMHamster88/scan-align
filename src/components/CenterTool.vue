<script setup lang="ts">
import type { Vec3 } from '../align/types'
import { formatNumber } from '../utils/format'
import ToolPanel from './ToolPanel.vue'

defineProps<{
  centerOffset: Vec3 | null
  pivot: Vec3
  busy: boolean
}>()

const emit = defineEmits<{ center: []; close: [] }>()
</script>

<template>
  <ToolPanel title="Center" icon="center" :pivot="pivot" @close="emit('close')">
    <p class="lead">
      Move the model so its <strong>bounding-box center</strong> sits at the world origin.
      Orientation is not changed.
    </p>

    <div class="section">
      <div class="section-title">Current center offset</div>
      <div class="readout-grid">
        <span class="axis x">X</span>
        <span class="val">{{ centerOffset ? formatNumber(centerOffset.x) : '—' }}</span>
        <span class="axis y">Y</span>
        <span class="val">{{ centerOffset ? formatNumber(centerOffset.y) : '—' }}</span>
        <span class="axis z">Z</span>
        <span class="val">{{ centerOffset ? formatNumber(centerOffset.z) : '—' }}</span>
      </div>
    </div>

    <button type="button" class="btn primary wide" :disabled="busy" @click="emit('center')">
      Center model
    </button>

    <div class="divider-line" />
    <p class="note">
      Use this after a rotation or a manual move to bring the part back to the origin.
      Rotation is preserved. The center is the current axis-aligned bounding-box center.
    </p>
  </ToolPanel>
</template>
