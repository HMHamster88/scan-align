# Scan Align

Browser-based STL scan alignment. Load a scan, center it, flatten a chosen face onto
the XY plane, square it up against XZ or YZ, and download the aligned STL.

Everything runs locally in the browser — no server, no uploads. The app is a static
site published on GitHub Pages.

## Features

- **STL loading** — binary and ASCII, file picker or drag and drop.
- **Auto-center** — the model is centered on load so rotations pivot around it.
- **3-point plane alignment** — rotate so the picked face is parallel to XY. The
  body is placed above the plane; `Flip 180°` covers the other side. An optional
  checkbox places the picked plane exactly at `Z = 0`.
- **2-point square-up** — choose XZ or YZ and rotate the model about Z so a picked
  edge becomes parallel to X or Y. The shortest rotation is always used.
- **Camera** — orbit, pan, zoom, and fit view; Z-up coordinates, adaptive grid and
  axes.
- **Export** — download `<name>_aligned.stl`; the current transform is baked in and
  facet normals are recomputed.
- **Large scans** — parsing and BVH construction run in a worker. A 249 MB /
  4.98M-triangle scan loads and renders at 60 fps on a desktop GPU.

## Workflow

1. **Load** an STL (file picker or drag and drop).
2. The model is **centered** automatically.
3. **Align to XY** — click 3 points on the face that should be flat, then `Align`.
4. **Square up** — choose `XZ` or `YZ`, click 2 points along a straight edge, then
   `Align`.
5. **Download** the aligned STL.

If a point is wrong, remove it with `×`, press `Esc`, or clear the step. `Start over`
returns to the centered, unaligned state.

## View controls

| Input | Action |
|---|---|
| Left drag | Orbit |
| Right drag / Shift + left drag | Pan |
| Wheel | Zoom |
| `R` | Fit view |
| `O` | Open a file |
| `Esc` / `Ctrl+Z` | Remove the last picked point |
| `Delete` | Clear the current step's points |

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
- Alignment is rotation-only. The optional `Z = 0` checkbox translates the picked
  plane onto the grid.
- Very large scans need a lot of memory. Chrome/Edge on desktop is recommended.

## Deployment

Pushing to `main` builds, tests, and deploys through GitHub Actions
(`.github/workflows/deploy.yml`). In the repository settings, set
**Pages → Source** to **GitHub Actions**.

Expected URL: <https://hmhamster88.github.io/scan-align/>

The Vite `base` is `./`, so the build also works from a repository subpath.
