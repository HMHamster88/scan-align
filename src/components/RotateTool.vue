<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Vec3 } from '../align/types'
import { formatNumber } from '../utils/format'
import ToolPanel from './ToolPanel.vue'

const props = defineProps<{
  orientation: Vec3
  snapRotate: boolean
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
  x.value = field(props.orientation.x)
  y.value = field(props.orientation.y)
  z.value = field(props.orientation.z)
}

watch(() => props.orientation, syncFields, { immediate: true })

function parse(value: string, fallback: number): number {
  const cleaned = value.trim().replace(',', '.')
  if (cleaned === '') return fallback
  const number = Number(cleaned)
  return Number.isFinite(number) ? number : fallback
}

function apply(): void {
  emit('apply', {
    x: parse(x.value, props.orientation.x),
    y: parse(y.value, props.orientation.y),
    z: parse(z.value, props.orientation.z),
  })
}

function onSnap(event: Event): void {
  emit('setSnap', (event.target as HTMLInputElement).checked)
}
</script>

<template>
  <ToolPanel title="Rotate" icon="rotate" :pivot="pivot" @close="emit('close')">
    <p class="lead">
      Drag an X, Y or Z ring in the viewport, or type an <strong>absolute orientation</strong>
      and press Set.
    </p>

    <div class="section">
      <div class="section-title">Orientation · absolute Euler XYZ</div>
      <div class="field-row">
        <div class="field">
          <label class="x">X°</label>
          <input v-model="x" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" @keydown.enter="apply" />
        </div>
        <div class="field">
          <label class="y">Y°</label>
          <input v-model="y" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" @keydown.enter="apply" />
        </div>
        <div class="field">
          <label class="z">Z°</label>
          <input v-model="z" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" @keydown.enter="apply" />
        </div>
      </div>
    </div>

    <button type="button" class="btn primary wide" :disabled="busy" @click="apply">
      Set orientation
    </button>

    <div class="hint-row">
      <label class="switch">
        <input type="checkbox" :checked="snapRotate" @change="onSnap" />
        Snap 15°
      </label>
      <span>hold Shift while dragging</span>
    </div>

    <div class="readout-line">
      <span>Current orientation</span>
      <span class="mono">
        {{ formatNumber(orientation.x, 1) }}° · {{ formatNumber(orientation.y, 1) }}° ·
        {{ formatNumber(orientation.z, 1) }}°
      </span>
    </div>

    <div class="divider-line" />
    <div class="success-line">
      <span class="tick">↻</span>
      <span>Drag the <span class="z">Z</span> ring to turn the model in the XY plane</span>
    </div>

    <button type="button" class="btn ghost wide" :disabled="busy" @click="emit('reset')">
      Reset orientation
    </button>
    <p class="note">
      Values are absolute world-space Euler angles (XYZ order). Numeric edits are exact and
      are not affected by the snap setting.
    </p>
  </ToolPanel>
</template>

