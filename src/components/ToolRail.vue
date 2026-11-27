<script setup lang="ts">
import type { ToolId } from '../workflow/types'
import ToolIcon from './ToolIcon.vue'

defineProps<{
  active: ToolId
  disabled: boolean
}>()

const emit = defineEmits<{ select: [tool: ToolId] }>()

const tools: Array<{ id: ToolId; label: string; separated?: boolean }> = [
  { id: 'center', label: 'Center' },
  { id: 'alignXY', label: 'Align XY' },
  { id: 'alignXZYZ', label: 'XZ / YZ' },
  { id: 'rotate', label: 'Rotate' },
  { id: 'translate', label: 'Translate' },
  { id: 'simplify', label: 'Simplify', separated: true },
]
</script>

<template>
  <nav class="rail" aria-label="Tools">
    <button
      type="button"
      :class="{ active: active === 'view' }"
      :disabled="disabled"
      @click="emit('select', 'view')"
    >
      <ToolIcon name="view" />
      <span>View</span>
    </button>

    <div class="rail-sep" />

    <template v-for="tool in tools" :key="tool.id">
      <div v-if="tool.separated" class="rail-sep" />
      <button
        type="button"
        :class="{ active: active === tool.id }"
        :disabled="disabled"
        @click="emit('select', tool.id)"
      >
        <ToolIcon :name="tool.id" />
        <span>{{ tool.label }}</span>
      </button>
    </template>
  </nav>
</template>
