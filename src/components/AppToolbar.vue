<script setup lang="ts">
import { formatBytes, formatCount } from '../utils/format'

defineProps<{
  hasModel: boolean
  fileName: string
  triangleCount: number
  fileSize: number
  format: string | null
  stageLabel: string
  canReset: boolean
  busy: boolean
}>()

const emit = defineEmits<{
  open: []
  fit: []
  save: []
  reset: []
  help: []
}>()
</script>

<template>
  <header class="toolbar">
    <div class="brand">
      <svg class="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 2.6 21 7.5v9L12 21.4 3 16.5v-9L12 2.6Z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
        <path d="m3.4 7.7 8.6 4.8 8.6-4.8M12 12.5v8.5" fill="none" stroke="currentColor"
          stroke-width="1.2" stroke-linejoin="round" />
      </svg>
      <span class="brand-name">Scan&nbsp;Align</span>
    </div>

    <div class="file-meta" :class="{ empty: !hasModel }">
      <template v-if="hasModel">
        <span class="file-name" :title="fileName">{{ fileName }}</span>
        <span class="file-stats">
          {{ formatCount(triangleCount) }} tris
          <span class="sep">·</span>
          {{ formatBytes(fileSize) }}
          <span v-if="format" class="format-chip">{{ format.toUpperCase() }}</span>
          <span class="stage-chip">{{ stageLabel }}</span>
        </span>
      </template>
      <span v-else class="file-empty">No model loaded</span>
    </div>

    <div class="toolbar-actions">
      <button type="button" class="btn" :disabled="busy" @click="emit('open')">
        Open STL
      </button>
      <button type="button" class="btn btn-ghost" :disabled="!hasModel" @click="emit('fit')">
        Fit view
      </button>
      <button
        type="button"
        class="btn btn-ghost reset-button"
        :disabled="!canReset || busy"
        @click="emit('reset')"
      >
        Start over
      </button>
      <button
        type="button"
        class="btn btn-primary"
        :disabled="!hasModel || busy"
        @click="emit('save')"
      >
        Download STL
      </button>
      <button
        type="button"
        class="icon-button help-button"
        title="Help"
        aria-label="Help"
        @click="emit('help')"
      >
        ?
      </button>
    </div>
  </header>
</template>
