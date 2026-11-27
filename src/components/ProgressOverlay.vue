<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  label: string
  progress: number | null
}>()

const percent = computed(() => {
  if (props.progress === null) return null
  return Math.round(Math.min(1, Math.max(0, props.progress)) * 100)
})
</script>

<template>
  <div class="overlay progress-overlay" role="status" aria-live="polite">
    <div class="progress-card">
      <div class="spinner" />
      <p class="progress-label">{{ label }}…</p>
      <div class="progress-track" :class="{ indeterminate: progress === null }">
        <div
          v-if="percent !== null"
          class="progress-fill"
          :style="{ width: `${percent}%` }"
        />
      </div>
      <span class="progress-value">{{ percent === null ? 'Working' : `${percent}%` }}</span>
    </div>
  </div>
</template>
