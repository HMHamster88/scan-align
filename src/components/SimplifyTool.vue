<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { Vec3 } from '../align/types'
import type { SimplifyJobState } from '../workflow/types'
import { formatBytes, formatCount, formatNumber, phaseLabel } from '../utils/format'
import ToolPanel from './ToolPanel.vue'

const props = defineProps<{
  sourceTriangles: number
  displayedTriangles: number
  sourceBytes: number
  displayedBytes: number
  simplified: boolean
  simplifiedPercent: number
  mode: 'percent' | 'triangles'
  targetPercent: number
  targetTriangles: number
  job: SimplifyJobState | null
  lastMs: number | null
  canApply: boolean
  canRevert: boolean
  pivot: Vec3
  busy: boolean
}>()

const emit = defineEmits<{
  close: []
  setMode: [mode: 'percent' | 'triangles']
  setPercent: [value: number]
  setTriangles: [value: number]
  apply: []
  cancel: []
  revert: []
}>()

const percentInput = ref('10')
const trianglesInput = ref('1000')
const now = ref(Date.now())
let timer: number | null = null

watch(
  () => props.targetPercent,
  (value) => {
    percentInput.value = String(Math.round(value))
  },
  { immediate: true },
)

watch(
  () => props.targetTriangles,
  (value) => {
    trianglesInput.value = String(value)
  },
  { immediate: true },
)

watch(
  () => props.job,
  (job) => {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
    if (job) {
      now.value = Date.now()
      timer = window.setInterval(() => {
        now.value = Date.now()
      }, 250)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (timer !== null) clearInterval(timer)
})

const elapsed = computed(() =>
  props.job ? Math.max(0, (now.value - props.job.startedAt) / 1000) : 0,
)

const fewerPercent = computed(() => {
  if (props.sourceTriangles <= 0) return 0
  return Math.max(0, 100 - (props.targetTriangles / props.sourceTriangles) * 100)
})

const targetTooLarge = computed(() => props.targetTriangles >= props.sourceTriangles)
const isLarge = computed(() => props.sourceBytes > 150 * 1024 * 1024)

function parseNumber(value: string): number | null {
  const cleaned = value.trim().replace(',', '.')
  if (cleaned === '') return null
  const number = Number(cleaned)
  return Number.isFinite(number) ? number : null
}

function commitPercent(): void {
  const value = parseNumber(percentInput.value)
  if (value === null) {
    percentInput.value = String(Math.round(props.targetPercent))
    return
  }
  emit('setPercent', value)
}

function commitTriangles(): void {
  const value = parseNumber(trianglesInput.value)
  if (value === null) {
    trianglesInput.value = String(props.targetTriangles)
    return
  }
  emit('setTriangles', value)
}

function onPercentSlider(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) emit('setPercent', value)
}

function preset(percent: number): void {
  emit('setMode', 'percent')
  emit('setPercent', percent)
}

function onEnter(event: KeyboardEvent, commit: () => void): void {
  commit()
  ;(event.target as HTMLInputElement).blur()
}
</script>

<template>
  <ToolPanel
    title="Simplify"
    icon="simplify"
    :pivot="pivot"
    :closable="!job"
    @close="emit('close')"
  >
    <p class="lead">
      Reduce the triangle count while keeping the shape. Targets are relative to the
      original scan; the full-resolution mesh is kept for reverting.
    </p>

    <div class="metric-list">
      <div class="metric-row">
        <span>Source</span>
        <strong>{{ formatCount(sourceTriangles) }} tris · {{ formatBytes(sourceBytes) }}</strong>
      </div>
      <div class="metric-row">
        <span>Displayed</span>
        <strong>
          {{ formatCount(displayedTriangles) }} tris ·
          {{ simplified ? `${formatNumber(simplifiedPercent, 1)}%` : '100%' }}
        </strong>
      </div>
      <div v-if="simplified" class="metric-row">
        <span>Displayed STL</span>
        <strong>≈ {{ formatBytes(displayedBytes) }}</strong>
      </div>
    </div>

    <p v-if="isLarge" class="note simplify-warning">
      Large mesh: the worker holds a second copy of the geometry. Expect roughly
      1–2 GB of temporary memory during the job.
    </p>

    <template v-if="!job">
      <div class="section">
        <div class="section-title">Target</div>
        <div class="segmented">
          <button
            type="button"
            :class="{ active: mode === 'percent' }"
            :disabled="busy"
            @click="emit('setMode', 'percent')"
          >
            Percent
          </button>
          <button
            type="button"
            :class="{ active: mode === 'triangles' }"
            :disabled="busy"
            @click="emit('setMode', 'triangles')"
          >
            Triangles
          </button>
        </div>
      </div>

      <template v-if="mode === 'percent'">
        <div class="range-row">
          <input
            class="range"
            type="range"
            min="1"
            max="99"
            step="1"
            :value="Math.round(targetPercent)"
            :disabled="busy"
            @input="onPercentSlider"
          />
          <input
            v-model="percentInput"
            class="num-input"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            spellcheck="false"
            :disabled="busy"
            @change="commitPercent"
            @keydown.enter.prevent="onEnter($event, commitPercent)"
          />
          <span class="unit">%</span>
        </div>
      </template>

      <template v-else>
        <div class="range-row">
          <input
            v-model="trianglesInput"
            class="num-input wide-input"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            spellcheck="false"
            :disabled="busy"
            @change="commitTriangles"
            @keydown.enter.prevent="onEnter($event, commitTriangles)"
          />
          <span class="unit">tris</span>
        </div>
      </template>

      <div class="preset-row">
        <button
          v-for="percent in [50, 25, 10, 5, 2]"
          :key="percent"
          type="button"
          class="preset-btn"
          :class="{ selected: Math.round(targetPercent) === percent }"
          :disabled="busy"
          @click="preset(percent)"
        >
          {{ percent }}%
        </button>
      </div>

      <p class="target-line">
        Target <strong>≈ {{ formatCount(targetTriangles) }} triangles</strong>
        <span v-if="fewerPercent > 0.05">· {{ formatNumber(fewerPercent, 1) }}% fewer</span>
      </p>
      <p v-if="targetTooLarge" class="note simplify-warning">
        Choose a target smaller than the source mesh.
      </p>

      <button
        type="button"
        class="btn primary wide"
        :disabled="!canApply || busy"
        @click="emit('apply')"
      >
        Apply simplification
      </button>
      <p class="note">
        Runs in the background — orbit, pan, zoom and Fit stay available. Save exports
        the displayed mesh.
      </p>
    </template>

    <template v-else>
      <div class="simplify-progress">
        <div class="phase-row">
          <span>{{ phaseLabel(job.phase) }}…</span>
          <span class="elapsed">{{ formatNumber(elapsed, 1) }} s</span>
        </div>
        <div class="progress-track" :class="{ indeterminate: job.fraction === null }">
          <div
            v-if="job.fraction !== null"
            class="progress-fill"
            :style="{ width: `${Math.round(job.fraction * 100)}%` }"
          />
        </div>
        <button type="button" class="btn ghost wide" @click="emit('cancel')">
          Cancel
        </button>
      </div>
    </template>

    <template v-if="simplified && !job">
      <div class="divider-line" />
      <div class="success-line">
        <span class="tick">✓</span>
        <span>
          Displayed {{ formatCount(displayedTriangles) }} tris ·
          {{ formatNumber(simplifiedPercent, 1) }}%
        </span>
      </div>
      <div v-if="lastMs !== null" class="readout-line">
        <span>Last job</span>
        <span class="mono">{{ (lastMs / 1000).toFixed(1) }} s</span>
      </div>
      <button
        type="button"
        class="btn ghost wide"
        :disabled="!canRevert || busy"
        @click="emit('revert')"
      >
        Revert to full resolution
      </button>
    </template>
  </ToolPanel>
</template>
