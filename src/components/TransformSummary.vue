<script setup lang="ts">
import type { Vec3 } from '../align/types'
import type { HistoryViewEntry } from '../workflow/types'
import { formatNumber } from '../utils/format'
import ToolPanel from './ToolPanel.vue'

defineProps<{
  orientation: Vec3
  position: Vec3
  currentSizeLabel: string
  sourceSizeLabel: string
  history: HistoryViewEntry[]
  historyIndex: number
  canUndo: boolean
  canRedo: boolean
}>()

const emit = defineEmits<{
  reset: []
  goto: [index: number]
  undo: []
  redo: []
}>()
</script>

<template>
  <ToolPanel title="Transform" icon="view" :pivot="position" :closable="false">
    <p class="lead">
      Pick a tool from the rail. Each operation applies immediately and can be undone.
    </p>

    <div class="section">
      <div class="section-title">Orientation · absolute Euler XYZ</div>
      <div class="readout-grid">
        <span class="axis x">X</span><span class="val">{{ formatNumber(orientation.x, 2) }}°</span>
        <span class="axis y">Y</span><span class="val">{{ formatNumber(orientation.y, 2) }}°</span>
        <span class="axis z">Z</span><span class="val">{{ formatNumber(orientation.z, 2) }}°</span>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Pivot position</div>
      <div class="readout-grid">
        <span class="axis x">X</span><span class="val">{{ formatNumber(position.x) }}</span>
        <span class="axis y">Y</span><span class="val">{{ formatNumber(position.y) }}</span>
        <span class="axis z">Z</span><span class="val">{{ formatNumber(position.z) }}</span>
      </div>
    </div>

    <div class="metric-list">
      <div class="metric-row"><span>Current size</span><strong>{{ currentSizeLabel }}</strong></div>
      <div class="metric-row"><span>Source size</span><strong>{{ sourceSizeLabel }}</strong></div>
    </div>

    <div class="section">
      <div class="section-title">History</div>
      <p v-if="history.length === 0" class="note">No operations yet.</p>
      <ul v-else class="history">
        <li
          v-for="(entry, index) in history"
          :key="`${index}-${entry.label}`"
          :class="{ current: index === historyIndex }"
          @click="emit('goto', index)"
        >
          <span class="hdot" />
          {{ entry.label }}
          <span v-if="index === historyIndex" class="meta">now</span>
        </li>
      </ul>
    </div>

    <div class="row">
      <button type="button" class="btn" :disabled="!canUndo" @click="emit('undo')">
        Undo
      </button>
      <button type="button" class="btn" :disabled="!canRedo" @click="emit('redo')">
        Redo
      </button>
    </div>
    <button type="button" class="btn ghost wide" @click="emit('reset')">
      Reset transform
    </button>
  </ToolPanel>
</template>
