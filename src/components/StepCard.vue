<script setup lang="ts">
defineProps<{
  index: number
  title: string
  state: 'idle' | 'active' | 'done' | 'disabled'
}>()
</script>

<template>
  <section class="step-card" :class="`is-${state}`">
    <header class="step-header">
      <span class="step-index">{{ state === 'done' ? '✓' : index }}</span>
      <h2 class="step-title">{{ title }}</h2>
      <span v-if="state === 'active'" class="step-badge">Active</span>
      <span v-else-if="state === 'done'" class="step-badge done">Done</span>
    </header>
    <div class="step-body">
      <slot />
    </div>
  </section>
</template>
