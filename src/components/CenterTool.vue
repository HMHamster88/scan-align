<script setup lang="ts">
import { computed } from 'vue'
import type { AxisKey, AxisSelection, Vec3 } from '../align/types'
import { formatNumber } from '../utils/format'
import ToolPanel from './ToolPanel.vue'

const props = defineProps<{
  centerOffset: Vec3 | null
  axes: AxisSelection
  pivot: Vec3
  busy: boolean
}>()

const emit = defineEmits<{
  center: []
  toggleAxis: [axis: AxisKey, enabled: boolean]
  close: []
}>()

const axesList: AxisKey[] = ['x', 'y', 'z']

const selectedLabels = computed(() =>
  axesList.filter((axis) => props.axes[axis]).map((axis) => axis.toUpperCase()),
)

const hasSelection = computed(() => selectedLabels.value.length > 0)

const buttonLabel = computed(() => {
  const labels = selectedLabels.value
  if (labels.length === 3) return 'Center model'
  if (labels.length === 0) return 'Center'
  return `Center ${labels.join(' / ')}`
})

function toggle(axis: AxisKey, event: Event): void {
  emit('toggleAxis', axis, (event.target as HTMLInputElement).checked)
}
</script>

<template>
  <ToolPanel title="Center" icon="center" :pivot="pivot" @close="emit('close')">
    <p class="lead">
      Move the model so its <strong>bounding-box center</strong> sits at the world origin.
      Choose which axes move; orientation is never changed.
    </p>

    <div class="section">
      <div class="section-title">Axes to center</div>
      <div class="axis-checks">
        <label
          v-for="axis in axesList"
          :key="axis"
          class="axis-check"
          :class="{ checked: axes[axis] }"
        >
          <input
            type="checkbox"
            :checked="axes[axis]"
            :disabled="busy"
            @change="toggle(axis, $event)"
          />
          <span class="axis-letter" :class="axis">{{ axis.toUpperCase() }}</span>
        </label>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Current center offset</div>
      <div class="readout-grid">
        <span class="axis x" :class="{ off: !axes.x }">X</span>
        <span class="val" :class="{ off: !axes.x }">
          {{ centerOffset ? formatNumber(centerOffset.x) : '—' }}
        </span>
        <span class="axis y" :class="{ off: !axes.y }">Y</span>
        <span class="val" :class="{ off: !axes.y }">
          {{ centerOffset ? formatNumber(centerOffset.y) : '—' }}
        </span>
        <span class="axis z" :class="{ off: !axes.z }">Z</span>
        <span class="val" :class="{ off: !axes.z }">
          {{ centerOffset ? formatNumber(centerOffset.z) : '—' }}
        </span>
      </div>
    </div>

    <p v-if="!hasSelection" class="note warning-note">Select at least one axis.</p>

    <button
      type="button"
      class="btn primary wide"
      :disabled="busy || !hasSelection"
      @click="emit('center')"
    >
      {{ buttonLabel }}
    </button>

    <div class="divider-line" />
    <p class="note">
      Unchecked axes keep their current offset. Use this after a rotation or a manual
      move to bring the part back to the origin. The center is the current axis-aligned
      bounding-box center.
    </p>
  </ToolPanel>
</template>
