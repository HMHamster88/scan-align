# Scan Align

**[Open the app →](https://hmhamster88.github.io/scan-align/)**

Browser-based STL scan alignment. Load a scan, use the alignment tools in any order,
and download the transformed STL. Everything runs locally in the browser — no server,
no uploads.

## Contents

- [Quick start](#quick-start)
- [Loading a scan](#loading-a-scan)
- [Viewport and camera](#viewport-and-camera)
- [Tools](#tools)
  - [View](#view)
  - [Center](#center)
  - [Align XY](#align-xy)
  - [Align XZ / YZ](#align-xz--yz)
  - [Rotate](#rotate)
  - [Translate](#translate)
  - [Simplify](#simplify)
- [Projection](#projection)
- [Undo and history](#undo-and-history)
- [Saving the result](#saving-the-result)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Tips and limitations](#tips-and-limitations)
- [Development and deployment](#development-and-deployment)

## Quick start

1. Open the app and load an STL file.
2. Use **Align XY** to make a face horizontal.
3. Use **Align XZ / YZ** to square an edge to an axis.
4. Optionally refine with **Rotate** / **Translate**, or reduce the mesh with **Simplify**.
5. Click **Save STL**.

The model is centered automatically when it is loaded. The tools can be used in any
order; the current transform is always shown in the **View** panel and in the status
bar.

## Loading a scan

- Click **Open** in the toolbar, or drag an STL file anywhere onto the app.
- Binary and ASCII STL files are supported.
- Everything stays on your machine; the file is never uploaded.
- On load, the model is centered on its bounding-box center and framed in the
  viewport.
- The source file is never modified. **Save STL** always creates a new download.
- Large files show a progress overlay while they are parsed and their picking index
  is built. A 249 MB / 4.98M-triangle scan takes a few seconds to load on a desktop
  machine.

## Viewport and camera

| Input | Action |
|---|---|
| Left drag | Orbit |
| Right drag or Shift + left drag | Pan |
| Wheel | Zoom |
| `R` | Fit the model in the view |

- The grid is the XY plane, and the red/green/blue lines are the X/Y/Z axes. The app
  is Z-up.
- **Fit** (toolbar or `R`) frames the transformed model.
- Use **Persp / Ortho** in the viewport's top-right corner (or `P`) to switch the
  camera projection. The switch preserves the current framing.
- Clicking a point only counts as a click when the pointer has barely moved; dragging
  orbits the camera instead.
- For accurate point picks, zoom in first. Orbit, pan and zoom remain available
  while a tool is active, except while dragging a transform gizmo.

## Tools

The left rail contains the active tools. Selecting a tool opens its panel; selecting
the same tool again, or its close button, returns to **View**. Switching tools clears
the current point picks.

### View

The default mode. The panel shows:

- absolute orientation (Euler X/Y/Z),
- pivot position,
- current and source dimensions,
- the transform history, including undo/redo buttons and clickable history entries.

Use this mode to inspect the result without changing it.

### Center

Moves the model so the **current bounding-box center** is at the world origin.
Orientation is not changed. Use it after a rotation or a manual move to bring the
part back to the origin.

The **Axes to center** checkboxes choose which coordinates move. For example, leave
Z unchecked to keep the part's current height while centering it over X and Y. At
least one axis must be selected; the button label shows the active axes.

Center is not the same as the rotation pivot: the pivot is the model's center point,
while Center uses the current axis-aligned bounding box. They can differ slightly
after a rotation.

### Align XY

Use this to make a chosen face horizontal.

1. Select **Align XY**.
2. Click **3 points** on the surface that should become flat. Pick points well apart;
   three points in a line cannot define a plane.
3. Check the points in the list. Remove a wrong point with `×`, or press `Esc` /
   `Ctrl+Z` to remove the last pick.
4. Optionally enable **Place the picked plane at Z = 0**. This translates the model
   so the picked face lies on the grid.
5. Press **Align to XY**.

The model is rotated so the triangle is parallel to the XY plane. The body is placed
above the plane. If the part ends up upside down, press **Flip 180°** in the panel
after applying the alignment.

### Align XZ / YZ

Use this to square the model against an axis after it has been made flat (or at any
other time).

1. Select **Align XZ / YZ**.
2. Choose the target plane:
   - **XZ** makes the picked edge parallel to the **X** axis.
   - **YZ** makes the picked edge parallel to the **Y** axis.
3. Click **2 points** along a straight edge.
4. Press **Align edge**.

The model rotates about Z by the shortest angle. Alignment is based on the line's
projection onto the XY plane, so the points must be separated when seen from above.

### Rotate

There are two ways to rotate:

- **Mouse:** drag the X (red), Y (green) or Z (blue) ring in the viewport. Rings use
  the model center as their pivot.
- **Numbers:** type an **absolute** orientation in X/Y/Z degrees. The model updates
  live while you type. Press Enter or leave the field to record one history step.

Other controls:

- **Snap 15°** snaps ring dragging to 15° increments. Holding Shift inverts the snap
  toggle while dragging.
- **Current orientation** is the actual world-space Euler orientation.
- **Reset orientation** sets the orientation to zero without moving the pivot.

Numeric values are absolute world-space Euler angles (XYZ order), not relative
offsets. Use dot or comma decimals.

### Translate

- **Mouse:** drag an axis arrow or a plane handle in the viewport.
- **Numbers:** type an **absolute pivot position**. The model moves live while you
  type. Press Enter or leave the field to record one history step.

Other controls:

- **Snap 1.0** snaps gizmo moves to 1 unit. Holding Shift inverts the snap toggle.
- **Current position** is the pivot's world position.
- **Reset pivot position** moves the pivot back to the origin.
- Use **Center** instead if you want the bounding-box center—not the pivot—at the
  origin.

### Simplify

Reduces the triangle count while keeping the shape.

- **Percent** targets a percentage of the **original** triangle count.
- **Triangles** targets an absolute triangle count.
- Presets: **50 / 25 / 10 / 5 / 2%**.
- The panel shows the source and displayed triangle counts and the estimated
  displayed STL size.

Press **Apply simplification** to start. The job runs in a worker:

- the viewport remains interactive (orbit, pan, zoom, Fit);
- other editing tools, Open, Save and undo/redo are locked until it finishes;
- the panel shows the phase and elapsed time, with a **Cancel** button;
- cancelling keeps the current mesh unchanged.

When it finishes, the simplified mesh is displayed and its picking index is rebuilt.
The transform and pivot are preserved. The target is always measured against the
original scan, so applying another target re-simplifies from full resolution.

To restore the original mesh, press **Revert to full resolution**. The transform is
kept. Simplification is not part of the transform undo history.

On a 249 MB / 4.98M-triangle scan, a 10% target takes about 13 seconds and uses a
significant amount of temporary worker memory. Start with a moderate target on very
large scans.

## Projection

Use **Persp** / **Ortho** in the viewport's top-right corner, or press `P`.

- The switch keeps the current orbit target, view direction and framing.
- Picking, point markers, labels, orbit, zoom and transform gizmos work in both
  projections.
- Orthographic view is useful when judging alignment or dimensions; perspective view
  is useful for inspecting the surface.

## Undo and history

- Every transform operation is recorded in the history stack: center, alignments,
  flips, numeric edits and gizmo drags.
- A numeric field edit is grouped into **one** history step when you press Enter or
  leave the field.
- `Ctrl+Z` / `Ctrl+Shift+Z` undo and redo. The top bar has the same buttons.
- With an alignment tool active, `Ctrl+Z` removes the last picked point first.
- Clicking an entry in the View panel's history restores that transform.
- **Simplify** is a geometry operation, not a pose operation, and is not part of this
  undo history. Use **Revert to full resolution** for that.

## Saving the result

Click **Save STL** in the toolbar. The current transform is baked into the displayed
mesh and facet normals are recomputed.

- Full-resolution mesh: `<name>_aligned.stl`
- Simplified mesh: `<name>_aligned_10pct.stl` (the percentage is the achieved
  percentage of the source)

Save always exports the **currently displayed** mesh. To export full resolution after
simplifying, press **Revert to full resolution**, then **Save STL**. The browser
downloads the file; the source file on disk is never changed.

## Keyboard shortcuts

| Input | Action |
|---|---|
| `V` / `C` | View / Center |
| `1` / `2` | Align XY / Align XZ-YZ |
| `3` / `4` / `5` | Rotate / Translate / Simplify |
| `R` | Fit view |
| `P` | Perspective / orthographic |
| `O` | Open a file |
| `Esc` | Remove the last pick / exit the active tool |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Delete` | Clear the current picks |

## Tips and limitations

- **STL is unitless.** The UI shows numbers without a unit; millimetres are the usual
  assumption.
- **Pick points on a real face or edge.** Use well-spread points and zoom in. Avoid
  picking across a rounded edge, a hole or a raised feature.
- **Align before simplifying** if you need maximum alignment precision. Simplifying
  first is faster and usually fine for rough alignment.
- **Check the result from two angles.** Use the projection switch, orbit, and the
  current dimensions in the View panel.
- **Up direction is ambiguous.** The three-point alignment places the picked face
  below the body; use **Flip 180°** if the part is upside down.
- **Large scans need memory.** Use a current desktop Chrome or Edge. A 249 MB /
  4.98M-triangle scan is supported, but simplification temporarily needs roughly
  1–2 GB more memory in the worker.
- **Projects are local.** Reloading the page loses the current transform and mesh;
  save the STL first.
- If a point click does not register, you probably dragged slightly. Use a short
  click, or zoom in further.

## Development and deployment

See [DEVELOPMENT.md](DEVELOPMENT.md) for local development, tests, project layout,
performance notes and GitHub Pages deployment.
