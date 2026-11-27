<script setup lang="ts">
defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <div v-if="open" class="overlay help-overlay" @click.self="emit('close')">
    <div class="help-card" role="dialog" aria-modal="true" aria-label="Scan Align help">
      <header class="help-header">
        <h2>Scan Align</h2>
        <button type="button" class="icon-button" title="Close" @click="emit('close')">×</button>
      </header>

      <div class="help-body">
        <section>
          <h3>Workflow</h3>
          <ol>
            <li>Open an STL. The model is centered automatically.</li>
            <li>Pick 3 points on the face that should be flat, then press <strong>Align</strong>.</li>
            <li>Pick 2 points along a straight edge, choose <strong>XZ</strong> or <strong>YZ</strong>,
              then press <strong>Align</strong>.</li>
            <li>Download the aligned STL.</li>
          </ol>
        </section>

        <section>
          <h3>View controls</h3>
          <dl class="help-keys">
            <dt>Left drag</dt><dd>Orbit</dd>
            <dt>Right drag / Shift + left</dt><dd>Pan</dd>
            <dt>Wheel</dt><dd>Zoom</dd>
            <dt>R</dt><dd>Fit view</dd>
            <dt>O</dt><dd>Open a file</dd>
            <dt>Esc / Ctrl+Z</dt><dd>Remove the last point</dd>
          </dl>
        </section>

        <section>
          <h3>Tips</h3>
          <ul>
            <li>Zoom in before picking to place points accurately.</li>
            <li>Use three well-spread, non-collinear points on the same face.</li>
            <li>The 2-point line should lie on a real straight edge.</li>
            <li><strong>Place the picked plane at Z = 0</strong> drops the aligned face onto the grid.</li>
            <li>If the part ends up on the wrong side, use <strong>Flip 180°</strong>.</li>
          </ul>
        </section>

        <p class="note">
          Everything runs locally in your browser. Nothing is uploaded. Large scans use a lot
          of memory — a desktop browser is recommended.
        </p>
      </div>
    </div>
  </div>
</template>
