# Scan Align

Browser-based STL scan alignment. Load a scan, center it, flatten a chosen face
onto the XY plane, square it up against XZ or YZ, and download the aligned STL.

Everything runs locally in the browser — no server, no uploads. The app is a static
site published on GitHub Pages.

## Workflow

1. **Load** an STL file (file picker or drag and drop).
2. The model is **centered** automatically on load.
3. **Align to XY** — click 3 points that should lie flat, then `Align`.
   Optionally drop that plane to `Z = 0`.
4. **Square up** — choose `XZ` or `YZ`, click 2 points on a straight edge, then
   `Align`.
5. **Save** — downloads `<name>_aligned.stl`.

## View controls

| Input | Action |
|---|---|
| Left drag | Orbit |
| Right drag / Shift + left drag | Pan |
| Wheel | Zoom |
| `R` | Fit view to model |
| `Esc` / `Ctrl+Z` | Remove last picked point |

## Development

Requires Node.js 22.12 or newer.

```sh
npm install
npm run dev
npm test
npm run build
npm run preview
```

The production build is a static site in `dist/`.

## Deployment

Pushing to `main` builds and deploys through GitHub Actions
(`.github/workflows/deploy.yml`). In the repository settings, set
**Pages → Source** to **GitHub Actions**.

The Vite `base` is `./`, so the build also works from a repository subpath.

## Sample files

Tested against the scans in `C:\Users\HMHamster\Documents\Freecad\Scans`.
`MiPhone.stl` is the reference case: after alignment its Z extent should be about
16.9 (from 64.1).
