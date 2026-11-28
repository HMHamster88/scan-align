# Scan Align — implementation plan

Browser-only STL scan alignment app, published to GitHub Pages. No backend: parsing,
alignment and export all run client-side.

- **Repo:** `git@github.com:HMHamster88/scan-align.git`
- **Stack:** Vue 3 + TypeScript + Vite + three.js + `three-mesh-bvh`
- **Runtime:** static files on GitHub Pages, no server, no uploads
- **Status:** v2 tool-based UI implemented, pending deploy

---

## 1. Confirmed decisions

| Topic | Decision |
|---|---|
| Framework | **Vue 3** (`<script setup lang="ts">`), not React |
| 3D | Plain three.js 0.187 (no react-three-fiber equivalent), driven by a viewer class |
| Coordinate system | **Z-up** (STL/CAD convention); XY is the ground plane |
| Center | Auto-center on load using the mesh bounding-box center; `Center` button available any time |
| Align to XY | Rotate so the 3 picked points are horizontal. Model is placed on the **+Z side** of that plane; `Flip 180°` covers the opposite case |
| Z position | Rotation only by default. `Set plane to Z=0` checkbox available, **off by default** |
| Square-up | Pick XZ or YZ; rotate about Z so the 2-point line is parallel to X (XZ) or Y (YZ). **Rotation only, no sideways translation** |
| Save | Binary STL download, transform baked in, normals recomputed |
| UI | Dark, compact CAD-style interface |
| Hosting | GitHub Pages via GitHub Actions, relative asset base (`base: './'`) |
| Units | STL is unitless; all UI numbers shown without a unit (mm implied) |

---

## 2. Sample data findings

Inspected from `C:\Users\HMHamster\Documents\Freecad\Scans`:

| File | Triangles | Raw bbox (X × Y × Z) | Notes |
|---|---:|---|---|
| `MiPhone.stl` | 248,454 | 88.8 × 178.8 × 64.1 | Tilted phone, binary STL, primary QA case |
| `MiPhoneAligned.stl` | 248,454 | 87.2 × 171.7 × **16.9** | Reference result: flat phone |
| `BoilerController.stl` | 211,270 | 72.7 × 18.4 × 90.7 | Small quick test |
| `BoilerController2.stl` | 430,090 | 90.8 × 19.3 × 71.2 | Medium test |
| `Mesh_PumpController_simple.stl` | 498,032 | 94.2 × 114.7 × 21.9 | Medium test |
| `Mesh_PumpController.stl` | **5,000,000** | 94.2 × 21.4 × 114.7 | 249 MB — performance stress case |
| `Ведро.stl` | 1,995,863 | 113.9 × 142.2 × 135.7 | Large test |

All files are binary STL. Surface centroids are within ~2 mm of bbox centers, so
bbox centering is safe for these scans. Some files contain a small number of
flipped facet normals (e.g. 54 in `MiPhone.stl`), so rendering is double-sided
and export recomputes normals from vertex winding.

**QA target:** after aligning `MiPhone.stl`, Z extent must be ≈ 16.9 (from 64.1).

---

## 3. User workflow

1. **Load STL** — file picker or drag-and-drop.
2. **Center** — automatic on load (bbox center to origin).
3. **Align to XY** — click 3 points that belong on a flat plane, then `Align`.
4. **Square up** — choose XZ or YZ, click 2 points on a straight edge, then `Align`.
5. **Save** — download `<original-name>_aligned.stl`.

If the reference pick is wrong, remove a point, clear the step, flip the model,
or start over. Alignment can be applied with no file loaded? No — the action
buttons stay disabled until a model is loaded.

---

## 4. UI layout

```
┌──────────────────────────────────────────────────────────────────────┐
│ Scan Align   MiPhone.stl · 248k tris · 88.8×178.8×64.1   [Open][Fit][Save] │
├────────────────────┬─────────────────────────────────────────────────┤
│ 1  Center          │                                                 │
│    ✓ centered      │              3D viewport (Z-up)                 │
│                    │                                                 │
│ 2  Align to XY     │        grid at z=0, axes, plane preview         │
│    3 points        │        P1 ●──● P2                                │
│    P1 …            │            ● P3                                 │
│    [Align] [Clear] │                                                 │
│                    │                                                 │
│ 3  Square up       │                                                 │
│    (•) XZ  ( ) YZ  │                                                 │
│    P4 ●──● P5      │                                                 │
│    [Align] [Clear] │                                                 │
│                    │                                                 │
│ 4  Save STL        │                                                 │
├────────────────────┴─────────────────────────────────────────────────┤
│ Click model to place point 2 of 3   ·   X 12.4  Y −4.1  Z 0.8        │
└──────────────────────────────────────────────────────────────────────┘
```

### Viewport

- **Left drag** orbit, **right drag / Shift+left** pan, **wheel** zoom.
- Touch: one finger orbit, two-finger pan/zoom (OrbitControls defaults).
- **Fit view** (`R`) frames the transformed model with padding; runs automatically
  after loading.
- Z-up camera; `GridHelper` rotated into XY; colored X/Y/Z axes with labels.
- Point markers stay a readable screen size at any zoom, labelled P1…P5.
- Translucent plane/line preview while picking.
- Hover read-out of surface coordinates in the status bar.
- Load/export progress overlay; indeterminate state while the picking index builds.

### Sidebar steps

1. **Center** — shows original size + triangle count; `Re-center` button recenters
   the current transformed bounding box.
2. **Align to XY** — pick exactly 3 points (list with coordinates and remove buttons),
   `Set plane to Z=0` checkbox, `Align`, `Clear`. Once applied: tilt angle, `Flip 180°`,
   `Redo picks`, and a check state.
3. **Square up** — enabled only after step 2. Plane radio (XZ / YZ), pick 2 points,
   `Align`, `Clear`. Shows applied yaw angle.
4. **Save** — `Download STL` plus the current size summary.

### Shortcuts

| Key | Action |
|---|---|
| `O` | Open file |
| `R` | Fit view |
| `Esc` | Remove last point |
| `Ctrl+Z` | Remove last point |
| `Delete` | Clear current step's points |

---

## 5. Alignment math

All computation in world space with `THREE.Vector3` / `Matrix4` (float64 math).

### Center

```text
c = (bboxMin + bboxMax) / 2
M ← translate(−c)
```

Applied once on load. Rotations then pivot around the model.

### 3-point plane → XY

```text
n = normalize((p2 − p1) × (p3 − p1))
if dot(n, centroid − p1) < 0: n = −n   // keep the body above the plane
R = rotation mapping n → (0, 0, 1)
M ← R · M
```

- Reject near-collinear points (`|cross|` below a relative epsilon).
- Reject points that are too close together relative to the model size.
- Normal sign only selects front/back; `Flip 180°` applies `Rx(π)` about the origin.
- Optional `Z=0`: compute `z0 = (R · p1).z`; apply `translate(0, 0, −z0)` before `R`
  (`M ← T · R · M`).
- Report the applied tilt: `acos(clamp(n.z, −1, 1))` in degrees.

### 2-point line → XZ / YZ

```text
dx = q2.x − q1.x
dy = q2.y − q1.y
θ  = atan2(dy, dx)                    // direction of the line projected on XY
XZ: α = −θ                            // line becomes parallel to X
YZ: α = π/2 − θ                       // line becomes parallel to Y
α = wrap to (−π/2, π/2]               // minimal rotation, never spins 180°
M ← Rz(α) · M
```

- Reject if the XY projection length is near zero (points on top of each other).
- Rotation about the world Z axis through the centered origin.

### Fit view

```text
radius  = half diagonal of the transformed bbox
vfov    = camera.fov, hfov = 2·atan(tan(vfov/2)·aspect)
dist    = radius / sin(min(vfov, hfov)/2) · 1.15
camera  = center + normalize(1, −1, 0.75) · dist
target  = center
```

---

## 6. Architecture

```
scan-align/
├─ .github/workflows/deploy.yml     # build + test + deploy to GitHub Pages
├─ index.html
├─ package.json
├─ tsconfig.json / tsconfig.app.json / tsconfig.node.json
├─ vite.config.ts                   # base: './', Vue plugin, ES workers
├─ README.md
├─ PLAN.md
└─ src/
   ├─ main.ts                    # createApp(App)
   ├─ App.vue                    # workflow state, file open/export orchestration
   ├─ components/
   │  ├─ AppToolbar.vue
   │  ├─ Viewport.vue            # canvas + ScanViewer lifecycle, pointer events
   │  ├─ StepPanel.vue
   │  ├─ StepCard.vue
   │  ├─ PointList.vue
   │  ├─ ProgressOverlay.vue
   │  ├─ HelpOverlay.vue
   │  └─ ToastStack.vue
   ├─ viewer/
   │  ├─ ScanViewer.ts           # scene, camera, controls, picking, render loop, fit
   │  ├─ environment.ts          # grid, axes, labels
   │  └─ markers.ts              # screen-sized point markers, preview geometry
   ├─ geometry/
   │  ├─ stl.ts                  # binary + ASCII parse, normals, binary write
   │  ├─ stl.worker.ts           # parse + BVH build; export transform
   │  ├─ api.ts                  # worker client
   │  └─ types.ts                # parsed/serialized payloads
   ├─ align/
   │  ├─ bounds.ts               # bounds, center, transformed bounds
   │  ├─ plane.ts                # 3-point alignment + validation
   │  ├─ yaw.ts                  # XZ/YZ square-up
   │  └─ types.ts
   ├─ workflow/
   │  ├─ useScanAlign.ts         # reactive state machine + actions
   │  └─ types.ts
   ├─ utils/
   │  ├─ format.ts               # numbers, bytes, file names
   │  └─ download.ts             # Blob download
   └─ style.css
└─ tests/
   ├─ alignment.test.ts
   ├─ bvh.test.ts
   └─ stl.test.ts
```

### State machine (Vue composable)

```ts
type Stage =
  | 'empty'         // no model
  | 'ready'         // loaded + centered, plane picks open
  | 'planeAligned'  // 3-point rotation applied, yaw picks open
  | 'yawAligned'    // fully aligned

interface WorkflowState {
  stage: Stage
  fileName: string
  fileSize: number
  triangleCount: number
  sourceSize: Vec3        // original bbox size
  currentSize: Vec3       // exact transformed bbox size
  planePoints: Vec3[]     // 0..3 world points
  yawPoints: Vec3[]       // 0..2 world points
  targetPlane: 'XZ' | 'YZ'
  dropToZero: boolean
  planeAngle: number | null
  yawAngle: number | null
  busy: { label: string; progress: number | null } | null
  pickingEnabled: boolean
  hoverPoint: Vec3 | null
}
```

- The transform matrix lives in `ScanViewer` (non-reactive `Matrix4`); the composable
  calls `viewer.applyRotation(...)`, `viewer.translate(...)`, `viewer.getTransform()`.
- Points are stored as plain `{x,y,z}` objects for reactivity and converted to
  `Vector3` for math/rendering.
- Undo levels: remove last point, clear step, reset all (matrix returns to centered state).

---

## 7. Rendering & performance

### Loading (large files)

1. `File.arrayBuffer()` on the main thread.
2. Transfer to a worker; detect binary vs ASCII (binary header count matches size, else
   ASCII if it starts with `solid`).
3. Parse into `Float32Array` positions; compute per-face normals in the same tight loop.
4. Build a `MeshBVH` in the worker; serialize with `cloneBuffers: false`.
5. Transfer positions, normals and BVH buffers to the main thread zero-copy.
6. Main thread: build `BufferGeometry`, set `geometry.boundsTree` via
   `MeshBVH.deserialize(..., { setIndex: false })`, install `acceleratedRaycast`,
   create the mesh, center, fit view.

Progress messages every ~250k triangles; a separate indeterminate state while the
BVH builds.

### Rendering

- `MeshStandardMaterial`, color ≈ `#b9bec9`, roughness 0.85, metalness 0,
  `side: DoubleSide` (scan normals are occasionally flipped).
- Per-face normals supplied by the worker → crisp faceted scan look without a
  main-thread normal pass.
- Hemisphere light + camera-attached headlight + ambient fill.
- `pixelRatio = min(devicePixelRatio, 2)`.
- BVH raycast only on click and throttled hover. Fallback to naive raycast if the
  BVH is unavailable.
- Memory warning above ~150 MB source file; desktop Chrome/Edge recommended.
- 5M triangles: positions ≈ 180 MB, normals ≈ 180 MB, BVH ≈ 100–200 MB.

### Picking

- Pointer down/up distance < 4 px and duration < 500 ms = click.
- Raycast against the model mesh; the first hit becomes a point.
- Markers are spheres scaled by camera distance every frame to stay readable.
- Picking is only active for the current step; clicks are ignored while a step is full.

---

## 8. Export

Worker job:

1. Receive a copy of positions + the 20-element transform matrix.
2. For each triangle: transform vertices, recompute the facet normal from winding.
3. Write the 80-byte header, `uint32` triangle count, then normal + 3 vertices per
   triangle as little-endian float32.
4. Transfer the output buffer; main thread creates a `Blob`, triggers a download as
   `<name>_aligned.stl`, then revokes the object URL.

- Progress reported while writing.
- Degenerate triangles are preserved so the triangle count matches the source.
- The transform is never baked into the live geometry; re-saving applies the current
  matrix, so it is always up to date.

---

## 9. Testing

### Unit tests (Vitest, no WebGL)

- **plane:** normal maps to +Z; all three points get equal Z; distances preserved;
  centroid ends above the plane; collinear / too-close picks rejected; 180° case.
- **yaw:** `Δy ≈ 0` for XZ, `Δx ≈ 0` for YZ; minimal angle chosen; degenerate
  projection rejected; center point stays fixed in XY.
- **center:** bbox center maps to the origin.
- **stl:** parse synthetic binary + ASCII fixtures; writer size/header/count;
  parse → write → parse round-trip; transformed bounds match expectations;
  normals unit length and consistent with winding.
- **workflow math:** applying plane + Z=0 leaves the picked points at `z = 0`.

### Manual QA

1. `MiPhone.stl`: center, pick 3 points on the flat back, align → Z extent ≈ 16.9;
   square up on a long edge → footprint ≈ 87 × 172; save, reload, confirm.
2. `BoilerController.stl`, `Mesh_PumpController_simple.stl`: general pass.
3. `Mesh_PumpController.stl` (249 MB): loads with progress, stays interactive,
   saves without crashing.
4. Saved file opens in FreeCAD at the expected size/orientation.
5. GitHub Pages URL under `/scan-align/` works (relative assets, worker loads).

---

## 10. Deployment

`vite.config.ts`:

```ts
export default defineConfig({
  base: './',
  plugins: [vue()],
  build: { target: 'es2022' },
  worker: { format: 'es' },
});
```

`.github/workflows/deploy.yml`:

- Trigger on push to `main` and manual dispatch.
- `permissions: contents: read, pages: write, id-token: write`.
- Nodes 24 LTS, `npm ci`, `npm test`, `npm run build`.
- `actions/configure-pages`, `upload-pages-artifact` (`dist`), `deploy-pages`.
- Enable Pages → Source: **GitHub Actions** once in repository settings.

`README.md`: what the app does, mouse controls, workflow, local dev, deployment.

---

## 11. Build order

- [x] Inspect sample scans; confirm sizes/triangle counts and QA targets
- [x] Confirm stack/decisions (Vue, rotation-only, dark UI, repo URL)
- [x] Initialize npm project and install dependencies
- [x] Scaffold Vite + Vue + TS, tsconfigs, base styles, Pages workflow, README
- [x] STL parse/worker + viewer (Z-up, grid, lights, OrbitControls, fit) + auto-center
- [x] Picking, markers, preview, 3-point plane alignment, validation
- [x] XZ/YZ square-up, flip, drop-to-Z=0, undo/clear
- [x] Export worker + download + progress
- [x] Unit tests, typecheck, performance pass on the 249 MB scan
- [x] Git init, remote `origin`, first commits; Pages deploy pending push

### Verified during implementation

- `MiPhone.stl` (248,454 tris): center, 3-point align, YZ square-up, save.
  Final bounds `88.98 × 172.33 × 20.69` (picks were taken on the uneven back;
  the plane's measured tilt was 29.7°). Export: 12,422,784 bytes, 248,454 tris,
  matching the transformed UI bounds.
- `Mesh_PumpController.stl` (249 MB, 4,980,330 tris): worker parse + BVH restore +
  render, 60 fps while idle, hover raycast works, export 249,016,584 bytes in 0.82 s.
- Unit tests: plane/yaw math, bounds, STL parse/write round-trip, BVH serialize/
  deserialize (including the reordered index).


---

## 12. Risks / open items

- **Browser memory** on the 5M-triangle scan (peak well above 1 GB during export).
  Mitigation: worker offload, release source buffers, warning in UI. A streamed
  File System Access export is a possible follow-up, not v1.
- **Picking precision** on coarse meshes — mitigated by zoom; optional snap-to-vertex
  mode is a later enhancement.
- **Up-direction ambiguity** after a 3-point pick — handled by `Flip 180°`.
- **STL scale/units** are not encoded in the format; dimensions are displayed raw.
- Worker + BVH serialization compatibility must be verified against
  `three-mesh-bvh@0.10` (serialize/deserialize API checked during implementation).

---

## 13. v2 update — tool-based UI (implemented)

The step wizard was replaced by a tool rail. The sections above are kept as the v1
record.

**Layout**

- Top bar: undo/redo, Fit, Open, Save STL, Help, file info.
- Left rail: View, Center, Align XY, Align XZ / YZ, Rotate, Translate.
- Contextual panel (322 px): the active tool; View shows the live transform + history.
- Viewport: markers for align tools; rotation rings / translation arrows in gizmos;
  a Persp/Ortho switch that preserves the current framing.
- Status bar: tool hint, hover coordinates, transform summary.

**Confirmed decisions**

- Numeric rotation and translation are **absolute poses**; the model updates live while
  typing, and Enter/leaving the field records one history step.
- **Center** uses the current axis-aligned bounding-box center. X/Y/Z checkboxes
  choose which axes move (all on by default).
- Snap defaults: 15° / 1 unit. Shift inverts the snap toggle while dragging.
- `Flip 180°` is a shortcut in Align XY, shown after an alignment has been applied.
- Rotation uses the three axis rings only; the free/outer gizmo rings are hidden.

**Transform model**

- A root group holds `position` + `quaternion`; the mesh is offset by the original
  bounding-box center. The root origin is the pivot (model center). Export matrix is
  `root.matrix × translate(−center)`.
- Alignment rotations pre-multiply the root quaternion (rotation about the pivot);
  drop-to-Z=0 becomes a world translation computed with the pivot.
- Absolute rotation is Euler XYZ in degrees; absolute translation is the pivot's world
  position.
- Every operation (align, center, flip, Set, gizmo drag) pushes a pose snapshot with
  its label and alignment flags. Undo/redo restores poses and flags; picks are cleared.
- Picks belong to the active align tool and are cleared when switching tools or
  changing the transform. Undo with picks removes the last pick first.

**Gizmos**

- `TransformControls` working in world space, attached to the model root before use.
- Rotate: X/Y/Z rings; translate: axis arrows and plane handles.
- OrbitControls are disabled only while a gizmo handle is dragged.
- Snap 15° / 1 unit; Shift inverts the active toggle.

**Verification**

- Absolute orientation fields update the model live; undo/redo and one history step per
  field edit work.
- Translate Set and Center (AABB) work; Center's readout is exact.
- Center with X/Y selected leaves Z and the pivot's Z unchanged; the history entry is
  `Center X/Y`, and undo/redo restore the previous pose.
- Export after a rotation + translation produces a binary STL whose bounds match the
  live transform; 248,454 triangles / 12,422,784 bytes.
- 249 MB / 4.98M-triangle scan loads and renders at 60 fps with the gizmo active.
- Perspective/orthographic switch preserves the view; picking, markers, labels, orbit,
  zoom and the transform gizmo work in both projections.
- `npm run typecheck`, 25 unit tests, and `npm run build` pass.

**Mockups**

- `C:\Users\HMHamster\AppData\Local\Temp\opencode\scan-align-ui-mockups\index.html`
- Six states (View, Center, Align XY, Align XZ/YZ, Rotate, Translate).
- Kept outside the repository; not added to git.

---

## 14. Simplify tool (implemented)

- Rail item after a divider: a geometry operation, not a transform.
- Targets are **percent of the original** or an absolute triangle count; presets
  50 / 25 / 10 / 5 / 2%.
- Runs in the existing STL worker using meshopt's `generatePositionRemap` for welding
  and three's `SimplifyModifier` (meshoptimizer WASM). `mergeVertices` cannot weld
  15M soup vertices because of V8's object property limit, so the meshopt remap is
  required before calling the modifier.
- The viewport stays interactive during the job (orbit/zoom/Fit); other tools, Open
  and Save are locked. The panel shows phase + elapsed + Cancel.
- On completion the simplified geometry replaces the displayed mesh, its BVH is
  rebuilt, and the pose is preserved. The original full-resolution mesh is retained.
- `Revert to full resolution` restores the original geometry and picking index; the
  transform is unchanged.
- Saving uses the displayed mesh; the filename gets a suffix such as
  `_aligned_10pct.stl`. Simplification is not added to the transform undo history.
- Browser verification:
  - MiPhone: 248,454 → 24,829 triangles (10.0%) in 0.5 s; revert and save
    (`MiPhone_aligned_10pct.stl`, 1.2 MB) work.
  - Mesh_PumpController: 4,980,330 → 497,552 triangles (10.0%) in 13.0 s at 60 fps
    while the worker runs; cancel leaves the current mesh untouched.
- The target percentage is relative to the original scan; re-simplifying always starts
  from the full-resolution source.
- Peak worker memory for the 249 MB scan is roughly 1–2 GB; the UI warns for large
  sources.


