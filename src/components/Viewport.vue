<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ScanViewer } from '../viewer/ScanViewer'
import type { Vec3 } from '../align/types'

const emit = defineEmits<{
  ready: [viewer: ScanViewer]
  pick: [point: Vec3]
  hover: [point: Vec3 | null]
  error: [message: string]
}>()

const host = ref<HTMLElement | null>(null)
const errorMessage = ref('')
let viewer: ScanViewer | null = null

onMounted(() => {
  if (!host.value) return
  try {
    viewer = new ScanViewer(host.value)
    viewer.onPick = (point) => emit('pick', point)
    viewer.onHover = (point) => emit('hover', point)
    if (import.meta.env.DEV) {
      // Dev-only handle used by automated UI checks; stripped from production builds.
      ;(window as unknown as { __scanAlignViewer?: ScanViewer }).__scanAlignViewer = viewer
    }
    emit('ready', viewer)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'WebGL could not be initialized in this browser.'
    errorMessage.value = message
    emit('error', message)
  }
})

onBeforeUnmount(() => {
  viewer?.dispose()
  if (import.meta.env.DEV) {
    delete (window as unknown as { __scanAlignViewer?: ScanViewer }).__scanAlignViewer
  }
  viewer = null
})
</script>

<template>
  <div ref="host" class="viewport">
    <div v-if="errorMessage" class="viewport-error">
      <h2>3D view unavailable</h2>
      <p>{{ errorMessage }}</p>
      <p class="note">Try a current desktop version of Chrome or Edge with hardware acceleration enabled.</p>
    </div>
  </div>
</template>
