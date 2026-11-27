<script setup lang="ts">
import type { Vec3 } from '../align/types'
import type { ToolId } from '../workflow/types'
import { formatNumber } from '../utils/format'
import ToolIcon from './ToolIcon.vue'

defineProps<{
  title: string
  icon: ToolId
  pivot: Vec3
  closable?: boolean
}>()

const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <aside class="panel">
    <div class="panel-head">
      <span class="picon"><ToolIcon :name="icon" /></span>
      <h2>{{ title }}</h2>
      <button
        v-if="closable !== false"
        type="button"
        class="panel-close"
        aria-label="Close tool"
        @click="emit('close')"
      >
        ×
      </button>
    </div>
    <div class="panel-body">
      <slot />
    </div>
    <div class="panel-foot">
      <span class="pivot-dot" />
      Pivot · model center
      <span class="mono">
        {{ formatNumber(pivot.x) }} {{ formatNumber(pivot.y) }} {{ formatNumber(pivot.z) }}
      </span>
    </div>
  </aside>
</template>
