<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Vec3 } from '../align/types'
import { formatNumber } from '../utils/format'
import ToolPanel from './ToolPanel.vue'

const props = defineProps<{
  position: Vec3
  snapTranslate: boolean
  pivot: Vec3
  busy: boolean
}>()

const emit = defineEmits<{
  close: []
  apply: [value: Vec3]
  reset: []
  setSnap: [value: boolean]
}>()

const x = ref('0.00')
const y = ref('0.00')
const z = ref('0.00')

function field(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : '0.00'
}

function syncFields(): void {
  x.value = field(props.position.x)
  y.value = field(props.position.y)
  z.value = field(props.position.z)
}

watch(() => props.position, syncFields, { immediate: true })

function parse(value: string, fallback: number): number {
  const cleaned = value.trim().replace(',', '.')
  if (cleaned === '') return fallback
  const number = Number(cleaned)
  return Number.isFinite(number) ? number : fallback
}

function apply(): void {
  emit('apply', {
    x: parse(x.value, props.position.x),
    y: parse(y.value, props.position.y),
    z: parse(z.value, props.position.z),
  })
}

function onSnap(event: Event): void {
  emit('setSnap', (event.target as HTMLInputElement).checked)
}
</script>

<template>
  <ToolPanel title="Translate" icon="translate" :pivot="pivot" @close="emit('close')">
    <p class="lead">
      Drag an axis arrow or a plane handle in the viewport, or type an
      <strong>absolute pivot position</strong> and press Set.
    </p>

    <div class="section">
      <div class="section-title">Pivot position · absolute world</div>
      <div class="field-row">
        <div class="field">
          <label class="x">X</label>
          <input v-model="x" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" @keydown.enter="apply" />
        </div>
        <div class="field">
          <label class="y">Y</label>
          <input v-model="y" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" @keydown.enter="apply" />
        </div>
        <div class="field">
          <label class="z">Z</label>
          <input v-model="z" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" @keydown.enter="apply" />
        </div>
      </div>
    </div>

    <button type="button" class="btn primary wide" :disabled="busy" @click="apply">
      Set position
    </button>

    <div class="hint-row">
      <label class="switch">
        <input type="checkbox" :checked="snapTranslate" @change="onSnap" />
        Snap 1.0
      </label>
      <span>hold Shift while dragging</span>
    </div>

    <div class="readout-line">
      <span>Current position</span>
      <span class="mono">
        {{ formatNumber(position.x) }} · {{ formatNumber(position.y) }} ·
        {{ formatNumber(position.z) }}
      </span>
    </div>

    <div class="divider-line" />
    <div class="success-line">
      <span class="tick">↔</span>
      Axis arrows move in world space
    </div>

    <button type="button" class="btn ghost wide" :disabled="busy" @click="emit('reset')">
      Reset pivot position
    </button>
    <p class="note">
      Translation moves the model center (the pivot). Use Center for a bounding-box
      recenter. Numeric edits are exact and not affected by snapping.
    </p>
  </ToolPanel>
</template>

