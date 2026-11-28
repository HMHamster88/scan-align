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
          <h3>Tools</h3>
          <ul>
            <li><strong>View</strong> — camera only; the panel shows the current transform and history.</li>
            <li><strong>Center</strong> — put the current bounding-box center at the origin; choose X, Y and Z independently.</li>
            <li><strong>Align XY</strong> — pick 3 points on a face; it becomes horizontal.</li>
            <li><strong>Align XZ / YZ</strong> — pick 2 points on an edge; square it to X or Y.</li>
            <li><strong>Rotate</strong> — drag a ring, or set an absolute orientation.</li>
            <li><strong>Translate</strong> — drag an axis/plane handle, or set an absolute pivot position.</li>
            <li><strong>Simplify</strong> — reduce the triangle count in the background; revert restores the full mesh.</li>
          </ul>
        </section>

        <section>
          <h3>View controls</h3>
          <dl class="help-keys">
            <dt>Left drag</dt><dd>Orbit</dd>
            <dt>Right drag / Shift + left</dt><dd>Pan</dd>
            <dt>Wheel</dt><dd>Zoom</dd>
            <dt>R</dt><dd>Fit view</dd>
            <dt>P</dt><dd>Perspective / orthographic</dd>
            <dt>O</dt><dd>Open a file</dd>
            <dt>Esc</dt><dd>Clear picks / exit the active tool</dd>
          </dl>
        </section>

        <section>
          <h3>Tool shortcuts</h3>
          <dl class="help-keys">
            <dt>V / C</dt><dd>View / Center</dd>
            <dt>1 / 2</dt><dd>Align XY / Align XZ-YZ</dd>
            <dt>3 / 4 / 5</dt><dd>Rotate / Translate / Simplify</dd>
            <dt>Ctrl+Z / Ctrl+Shift+Z</dt><dd>Undo / redo</dd>
            <dt>Delete</dt><dd>Clear the current picks</dd>
          </dl>
        </section>

        <section>
          <h3>Notes</h3>
          <ul>
            <li>Rotations and gizmos use the <strong>model center</strong> as the pivot.</li>
            <li>Numeric fields are <strong>absolute</strong> poses and update the model live; press Enter or leave a field to record one history step.</li>
            <li>Snap is 15° for rotation and 1 unit for translation; holding Shift inverts the snap toggle while dragging.</li>
            <li>Changing a transform clears point picks that no longer match.</li>
            <li>Everything runs locally. Large scans use a lot of memory — a desktop browser is recommended.</li>
          </ul>
        </section>

        <p class="note">
          The source STL is never modified. Save writes the current transform into a new
          binary STL with facet normals recomputed.
        </p>
      </div>
    </div>
  </div>
</template>
