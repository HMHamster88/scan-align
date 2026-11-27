# Scan Align

Browser-based STL scan alignment. Load a scan, use the alignment tools in any order,
and download the transformed STL.

Everything runs locally in the browser — no server, no uploads. The app is a static
site published on GitHub Pages.

## Tools, not steps

The left rail contains the active editing modes. Every tool is available at any
time, and each operation is applied immediately.

| Tool | What it does |
|---|---|
| **View** | Camera and a read-only transform/history panel |
| **Center** | Moves the current bounding-box center to the world origin |
| **Align XY** | Pick 3 points on a face; the face becomes horizontal. Optional `Z = 0`; flip shortcut after applying |
| **Align XZ / YZ** | Pick 2 points on a straight edge; rotate about Z so it is parallel to X (XZ) or Y (YZ) |
| **Rotate** | Drag an X/Y/Z ring, or enter an **absolute** Euler orientation |
| **Translate** | Drag an axis arrow/plane handle, or enter an **absolute** pivot position |
| **Simplify** | Reduce the triangle count; targets are percentages of the original scan. The full mesh is kept for reverting |

- **Pivot:** the model center. Gizmo rotations and numeric orientations turn around
  this point.
- **Numeric fields are absolute.** Enter the pose and the model updates live. Press
  Enter or leave the field to record one history step. Use dot or comma decimals.
- **Snap:** 15° rotation / 1 unit translation. Holding Shift inverts the snap toggle
  while dragging a gizmo.
- **History:** every operation is recorded; undo/redo in the top bar or the View
  panel. Clicking a history entry restores that state.
- **Picks:** point picks belong to the active alignment tool and are cleared when a
  transform changes or the tool is switched.
- **Projection:** Persp / Ortho switch in the viewport top-right (or `P`). The switch
  preserves the current framing; picking, gizmos, markers and labels work in both.
- **Simplify:** runs in a worker and targets are relative to the original scan.
  The viewport stays interactive with orbit/zoom/Fit while it runs; other editing
  tools, Open and Save are locked until it finishes. `Cancel` keeps the current mesh.
  Saving uses the displayed mesh, with a `_10pct` style filename suffix. The full
  resolution mesh remains available via `Revert to full resolution`. Simplification
  is not part of the transform undo history.

## Workflow

1. **Load** an STL (file picker or drag and drop). The model is centered automatically.
2. Choose a tool:
   - **Align XY** — click 3 points, then `Align to XY`.
   - **Align XZ / YZ** — choose XZ or YZ, click 2 points, then `Align edge`.
   - **Rotate** — drag a ring or type an absolute orientation that updates live.
   - **Translate** — drag an axis or type an absolute pivot position that updates live.
   - **Center** — recenter the bounding box at any time.
   - **Simplify** — choose a target and `Apply`. The 249 MB / 4.98M-triangle scan
     takes about 13 s and stays at 60 fps while the worker runs.
3. **Save STL** — downloads the displayed mesh with the current transform baked in
   and facet normals recomputed. Full resolution: `<name>_aligned.stl`; simplified:
   `<name>_aligned_10pct.stl`.

The body is placed above the picked plane; use `Flip 180°` in the Align XY panel if
the part ends up upside down.

## View controls

| Input | Action |
|---|---|
| Left drag | Orbit |
| Right drag / Shift + left drag | Pan |
| Wheel | Zoom |
| `V` / `C` | View / Center |
| `1` / `2` | Align XY / Align XZ-YZ |
| `3` / `4` | Rotate / Translate |
| `5` | Simplify |
| `R` | Fit view |
| `P` | Toggle perspective / orthographic |
| `O` | Open a file |
| `Esc` | Remove the last pick / exit the active tool |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Delete` | Clear the current picks |

## Development

Requires Node.js 22.12 or newer.

```sh
npm install
npm run dev        # local dev server
npm test           # unit tests (alignment math, STL round-trip, BVH restore)
npm run typecheck
npm run build      # static site in dist/
npm run preview
```

## Notes

- STL is unitless; numbers are displayed without a unit (millimetres are implied).
- Rotation and translation use the model-center pivot. **Center** uses the current
  axis-aligned bounding-box center, so it can differ slightly from the pivot after a
  rotation.
- Very large scans need a lot of memory. Chrome/Edge on desktop is recommended.
  A 249 MB / 4.98M-triangle scan loads and renders at 60 fps on a desktop GPU.
- Simplification of the 4.98M-triangle scan takes about 13 s and needs roughly
  1–2 GB of temporary memory in the worker. Use `Revert to full resolution` to get
  the original mesh back without reloading the file.

## Deployment

Pushing to `main` builds, tests, and deploys through GitHub Actions
(`.github/workflows/deploy.yml`). In the repository settings, set
**Pages → Source** to **GitHub Actions**.

Expected URL: <https://hmhamster88.github.io/scan-align/>

The Vite `base` is `./`, so the build also works from a repository subpath.
