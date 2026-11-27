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
  <div class="points">
    <p v-if="points.length === 0" class="empty-note">{{ emptyText }}</p>
    <div v-for="(point, index) in points" :key="index" class="point">
      <span class="dot" :style="{ background: colors[index] ?? '#ffffff' }" />
      <span class="pname">P{{ startIndex + index }}</span>
      <span class="pvals">
        {{ formatNumber(point.x) }}, {{ formatNumber(point.y) }}, {{ formatNumber(point.z) }}
      </span>
      <button
        v-if="removable"
        type="button"
        class="xdel"
        title="Remove point"
        @click="emit('remove', index)"
      >
        ×
      </button>
    </div>
  </div>
</template>
