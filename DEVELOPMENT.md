# Development and deployment

Development notes for Scan Align. For user instructions, see [README.md](README.md).

**Live app:** <https://hmhamster88.github.io/scan-align/>

## Requirements

- Node.js **22.12 or newer** (tested with Node 26).
- A current desktop browser with WebGL 2 for using the app (Chrome/Edge recommended).
- The app and worker use only client-side code; there is no backend.

## Local development

```sh
npm install
npm run dev        # Vite dev server, usually http://localhost:5173/
npm run typecheck  # vue-tsc
npm test           # Vitest unit tests
npm run build      # static production build in dist/
npm run preview    # serve the production build locally
```

## Project layout

```text
scan-align/
├─ .github/workflows/deploy.yml   # build, test and deploy to GitHub Pages
├─ index.html
├─ public/                        # favicon and other static files
├─ src/
│  ├─ App.vue                     # layout, keyboard shortcuts, workflow wiring
│  ├─ style.css
│  ├─ align/                      # centering, plane/yaw math, bounds
│  ├─ components/                 # toolbar, tool rail/panels, viewport, overlays
│  ├─ geometry/
│  │  ├─ stl.ts                   # binary/ASCII parse, normals, binary write
│  │  ├─ stl.worker.ts            # parse, simplify, BVH build, export
│  │  ├─ api.ts                   # typed worker client
│  │  └─ types.ts
│  ├─ viewer/
│  │  ├─ ScanViewer.ts            # scene, cameras, controls, gizmos, picking
│  │  ├─ environment.ts           # grid, axes, labels
│  │  └─ markers.ts               # point markers and preview
│  ├─ workflow/
│  │  ├─ useTools.ts              # state machine, history, actions
│  │  └─ types.ts
│  └─ utils/
└─ tests/
```

## Tests

The Vitest suite covers:

- plane and yaw alignment math, including validation and shortest-rotation cases,
- bounds and center calculations,
- binary/ASCII STL parsing and binary STL writing/round-trip,
- BVH serialize/deserialize and the reordered picking index,
- filename suffixes and worker phase labels.

Run `npm test`. Current suite: **25 tests**.

## Technical notes

### STL and coordinates

- STL is unitless; the UI displays numbers without a unit. Millimetres are the usual
  assumption.
- The app is Z-up: XY is the ground plane and Z points up.
- Binary and ASCII STL are supported. Binary exports use recomputed facet normals.
- The source file is never modified; **Save STL** creates a new download.

### Transform model

- A root group stores position + quaternion; the mesh is offset by the original
  bounding-box center. The root origin is the rotation pivot (the model center).
- The export matrix is `root matrix × translate(−center)`.
- **Center** translates the current axis-aligned bounding-box center to the origin;
  it does not change orientation. The pivot can differ slightly from that AABB center
  after a rotation.
- Absolute Euler values are world-space XYZ; absolute translation is the pivot's
  world position.
- Each transform operation stores a pose snapshot in the history stack. Point picks
  are separate and are cleared when the transform changes or the tool is switched.

### Large scans and workers

- STL parsing, BVH construction, simplification and export run in a Web Worker.
- Picking uses `three-mesh-bvh`; the BVH is serialized in the worker and restored on
  the main thread.
- The original full-resolution geometry is retained while a simplified mesh is
  displayed, so **Revert** does not need to reparse the file.
- Large-file handling was tested with `Mesh_PumpController.stl`
  (4,980,330 triangles, 249 MB): parse + BVH + render, and 60 fps interaction.

### Simplification

- The worker welds the triangle soup with
  `MeshoptSimplifier.generatePositionRemap()` and then calls three's
  `SimplifyModifier` (a meshoptimizer WASM wrapper).
- `SimplifyModifier` alone is not enough for these scans: its internal
  `mergeVertices` uses a plain object hash and hits V8's property limit on a 15M
  vertex soup. The meshopt remap is required first.
- Target percentages are relative to the original scan. The worker targets an index
  count and returns the achieved triangle count, which may differ slightly.
- The simplified mesh is expanded back to a non-indexed triangle soup, with normals
  and a fresh BVH, so the viewer/export paths stay unchanged.
- Simplification is **not** part of the pose undo history; the Simplify panel has a
  dedicated Revert action.

### Measured performance

| Operation | Result |
|---|---|
| MiPhone simplify to 10% | 248,454 → 24,829 triangles, ~0.5 s |
| PumpController simplify to 10% | 4,980,330 → 497,552 triangles, ~13 s |
| Main-thread frame rate during PumpController simplify | 60 fps |
| PumpController load (parse + BVH + render) | ~3 s after file read |
| Simplification worker memory | roughly 1–2 GB peak for 249 MB input |

Browser memory is the limiting factor on very large scans. Closing other tabs and
choosing a less aggressive target helps.

## Deployment

The app is a static Vite build; there is no server component.

Pushing to `main` runs `.github/workflows/deploy.yml`:

1. install with `npm ci`,
2. run `vue-tsc`, tests and `vite build`,
3. publish `dist/` through GitHub Pages.

Repository setup:

1. Push the repository.
2. Open **Settings → Pages**.
3. Set **Source** to **GitHub Actions**.

Expected URL: <https://hmhamster88.github.io/scan-align/>

The Vite `base` is `./`, so the build also works from a repository subpath. The
worker is emitted as a separate ES module chunk; both the page and worker must be
served from the same static site.

### Verifying a deployment

- Open the Pages URL.
- Load a small STL, use Align XY and Save STL.
- Reload the page and load the saved output.
- For large-file checks, load a multi-hundred-MB scan and confirm the worker progress
  overlay appears.
