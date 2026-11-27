<script setup lang="ts">
import type { Vec3 } from '../align/types'
import { formatNumber } from '../utils/format'

defineProps<{
  points: Vec3[]
  startIndex: number
  colors: readonly string[]
  removable: boolean
  emptyText: string
}>()

const emit = defineEmits<{ remove: [index: number] }>()
</script>

<template>
  <div class="point-list">
    <p v-if="points.length === 0" class="note empty-note">{{ emptyText }}</p>
    <div v-for="(point, index) in points" :key="index" class="point-row">
      <span class="dot" :style="{ background: colors[index] ?? '#ffffff' }" />
      <span class="coords">
        <span class="point-name">P{{ startIndex + index }}</span>
        <span class="point-values">
          {{ formatNumber(point.x) }}, {{ formatNumber(point.y) }}, {{ formatNumber(point.z) }}
        </span>
      </span>
      <button
        v-if="removable"
        type="button"
        class="point-remove"
        title="Remove point"
        @click="emit('remove', index)"
      >
        ×
      </button>
    </div>
  </div>
</template>
