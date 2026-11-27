<script setup lang="ts">
import type { Toast } from '../workflow/types'

defineProps<{ toasts: Toast[] }>()
const emit = defineEmits<{ dismiss: [id: number] }>()
</script>

<template>
  <div class="toast-stack" aria-live="polite">
    <div
      v-for="toast in toasts"
      :key="toast.id"
      class="toast"
      :class="`toast-${toast.tone}`"
    >
      <span class="toast-dot" />
      <span class="toast-message">{{ toast.message }}</span>
      <button type="button" class="toast-close" title="Dismiss" @click="emit('dismiss', toast.id)">
        ×
      </button>
    </div>
  </div>
</template>
