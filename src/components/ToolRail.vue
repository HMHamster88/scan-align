<script setup lang="ts">
import type { ToolId } from '../workflow/types'
import ToolIcon from './ToolIcon.vue'

defineProps<{
  active: ToolId
  disabled: boolean
}>()

const emit = defineEmits<{ select: [tool: ToolId] }>()

const tools: Array<{ id: ToolId; label: string }> = [
  { id: 'center', label: 'Center' },
  { id: 'alignXY', label: 'Align XY' },
  { id: 'alignXZYZ', label: 'XZ / YZ' },
  { id: 'rotate', label: 'Rotate' },
  { id: 'translate', label: 'Translate' },
]
</script>

<template>
  <nav class="rail" aria-label="Tools">
    <button
      type="button"
      :class="{ active: active === 'view' }"
      @click="emit('select', 'view')"
    >
      <ToolIcon name="view" />
      <span>View</span>
    </button>

    <div class="rail-sep" />

    <button
      v-for="tool in tools"
      :key="tool.id"
      type="button"
      :class="{ active: active === tool.id }"
      :disabled="disabled"
      @click="emit('select', tool.id)"
    >
      <ToolIcon :name="tool.id" />
      <span>{{ tool.label }}</span>
    </button>
  </nav>
</template>
