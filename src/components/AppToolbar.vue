<script setup lang="ts">
import { formatBytes, formatCount } from '../utils/format'

defineProps<{
  hasModel: boolean
  fileName: string
  triangleCount: number
  displayedTriangleCount: number
  simplifiedPercent: number | null
  fileSize: number
  format: string | null
  busy: boolean
  canUndo: boolean
  canRedo: boolean
}>()

const emit = defineEmits<{
  open: []
  fit: []
  save: []
  undo: []
  redo: []
  help: []
}>()
</script>

<template>
  <header class="topbar">
    <div class="brand">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 2.6 21 7.5v9L12 21.4 3 16.5v-9L12 2.6Z" />
        <path d="m3.4 7.7 8.6 4.8 8.6-4.8M12 12.5v8.5" stroke-width="1.1" />
      </svg>
      <span>Scan&nbsp;Align</span>
    </div>

    <div class="filemeta" :class="{ empty: !hasModel }">
      <template v-if="hasModel">
        <strong :title="`${fileName} — ${formatCount(triangleCount)} source triangles`">
          {{ fileName }}
        </strong>
        <small>
          {{ formatCount(displayedTriangleCount) }} tris ·
          {{ formatBytes(simplifiedPercent === null ? fileSize : 84 + displayedTriangleCount * 50) }}
          <span v-if="format"> · {{ format.toUpperCase() }}</span>
          <span v-if="simplifiedPercent !== null" class="simplified-chip">
            SIMPLIFIED {{ simplifiedPercent.toFixed(1) }}%
          </span>
        </small>
      </template>
      <small v-else>No model loaded</small>
    </div>

    <div class="actions">
      <button
        type="button"
        class="icon-btn"
        title="Undo"
        aria-label="Undo"
        :disabled="!canUndo || busy"
        @click="emit('undo')"
      >
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"
          stroke-linecap="round" stroke-linejoin="round">
          <path d="M7.5 5.5 3.5 9.5l4 4" />
          <path d="M3.5 9.5h8a4.5 4.5 0 0 1 0 9" />
        </svg>
      </button>
      <button
        type="button"
        class="icon-btn"
        title="Redo"
        aria-label="Redo"
        :disabled="!canRedo || busy"
        @click="emit('redo')"
      >
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"
          stroke-linecap="round" stroke-linejoin="round">
          <path d="M12.5 5.5l4 4-4 4" />
          <path d="M16.5 9.5h-8a4.5 4.5 0 0 0 0 9" />
        </svg>
      </button>

      <span class="vline" />

      <button type="button" class="tb ghost" :disabled="!hasModel" @click="emit('fit')">
        <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor"
          stroke-width="1.5" aria-hidden="true">
          <path d="M7 3H3v4M13 3h4v4M17 13v4h-4M7 17H3v-4" />
        </svg>
        Fit
      </button>
      <button type="button" class="tb" :disabled="busy" @click="emit('open')">Open</button>
      <button
        type="button"
        class="tb primary"
        :disabled="!hasModel || busy"
        @click="emit('save')"
      >
        Save STL
      </button>
      <button
        type="button"
        class="icon-btn round"
        title="Help"
        aria-label="Help"
        @click="emit('help')"
      >
        ?
      </button>
    </div>
  </header>
</template>
