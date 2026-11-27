<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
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
  begin: [label: string]
  preview: [value: Vec3]
  commit: []
  reset: []
  setSnap: [value: boolean]
}>()

const x = ref('0.00')
const y = ref('0.00')
const z = ref('0.00')
const editing = ref(false)

function field(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : '0.00'
}

function syncFields(): void {
  x.value = field(props.position.x)
  y.value = field(props.position.y)
  z.value = field(props.position.z)
}

watch(
  () => props.position,
  () => {
    if (!editing.value) syncFields()
  },
  { immediate: true },
)

function parse(value: string, fallback: number): number {
  const cleaned = value.trim().replace(',', '.')
  if (cleaned === '') return fallback
  const number = Number(cleaned)
  return Number.isFinite(number) ? number : fallback
}

function beginEdit(): void {
  if (editing.value) return
  editing.value = true
  emit('begin', 'Set position')
}

function preview(): void {
  emit('preview', {
    x: parse(x.value, props.position.x),
    y: parse(y.value, props.position.y),
    z: parse(z.value, props.position.z),
  })
}

function onInput(axis: 'x' | 'y' | 'z', event: Event): void {
  const value = (event.target as HTMLInputElement).value
  if (axis === 'x') x.value = value
  else if (axis === 'y') y.value = value
  else z.value = value

  beginEdit()
  preview()
}

function onFocus(): void {
  beginEdit()
}

function commitEdit(): void {
  if (!editing.value) return
  editing.value = false
  emit('commit')
}

function onBlur(): void {
  commitEdit()
}

function onEnter(event: KeyboardEvent): void {
  commitEdit()
  ;(event.target as HTMLInputElement).blur()
}

function onSnap(event: Event): void {
  emit('setSnap', (event.target as HTMLInputElement).checked)
}

onBeforeUnmount(() => {
  commitEdit()
})
</script>

<template>
  <ToolPanel title="Translate" icon="translate" :pivot="pivot" @close="emit('close')">
    <p class="lead">
      Drag an axis arrow or plane handle in the viewport, or type an
      <strong>absolute pivot position</strong>. The model updates live while you type.
    </p>

    <div class="section">
      <div class="section-title">Pivot position · absolute world</div>
      <div class="field-row">
        <div class="field">
          <label class="x">X</label>
          <input
            :value="x"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            spellcheck="false"
            @focus="onFocus"
            @input="onInput('x', $event)"
            @blur="onBlur"
            @keydown.enter.prevent="onEnter"
          />
        </div>
        <div class="field">
          <label class="y">Y</label>
          <input
            :value="y"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            spellcheck="false"
            @focus="onFocus"
            @input="onInput('y', $event)"
            @blur="onBlur"
            @keydown.enter.prevent="onEnter"
          />
        </div>
        <div class="field">
          <label class="z">Z</label>
          <input
            :value="z"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            spellcheck="false"
            @focus="onFocus"
            @input="onInput('z', $event)"
            @blur="onBlur"
            @keydown.enter.prevent="onEnter"
          />
        </div>
      </div>
    </div>

    <p class="note">
      Updates live. Press Enter or leave a field to record one history step.
    </p>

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
      <span>Axis arrows move in world space</span>
    </div>

    <button type="button" class="btn ghost wide" :disabled="busy" @click="emit('reset')">
      Reset pivot position
    </button>
    <p class="note">
      Translation moves the model center (the pivot). Use Center for a bounding-box
      recenter. Numeric edits are exact and not affected by snapping. Changes are grouped
      into one history step per edit.
    </p>
  </ToolPanel>
</template>
