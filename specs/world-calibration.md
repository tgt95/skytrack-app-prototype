# F005 — World detail and calibration workspace

## Source

**Authority:** APPROVED by the Owner's direct implementation request on 2026-12-15, with the supplied “SkyTrack — 3D World Management & Calibration UI/UX Specification” as the interaction and data handoff. The linked Figma World Management screens are the visual reference: [World Management](https://www.figma.com/design/of3ahNcswHjTohleT3V4UB/-D--02.04.-World-Management?node-id=10001-441&t=jzZpTOXMiOoaW11I-4).

**Precedence:** Existing World revision and GLB storage contracts remain authoritative for compatibility. The handoff defines behavior and initial values. Figma defines panel, viewport, toolbar, and status-bar composition. On 2026-12-15, the Owner chose the handoff navigation order **Overview → Ground → Scale → Location → Spawn** over the different order shown in the Figma rail.

## User goal

Inspect an imported 3D World, calibrate its transform, scale, geospatial origin and drone spawn point, then save a revision for the World and its existing mission consumers.

## DEC-WORLD-CALIBRATION

Authority: APPROVED

On 2026-12-15, the Owner requested implementation of the supplied World detail/calibration handoff and Figma design in the standalone Mission Studio. The Owner selected the handoff's strict navigation order, Overview → Ground → Scale → Location → Spawn, where the Figma rail shows a different step order.

On 2026-12-23, the Owner approved the P1–P3 Ground alignment extension: a Z=0 slice guide and bounding-box-center pivot with pivot compensation; 15° Shift snapping and axis/flip presets; one-point height, three-point plane, and two-point vertical alignment with editable preview markers; heading preservation by default with optional first-edge-to-X alignment and P1-to-origin anchoring; and sampled area-weighted RANSAC suggestions with preview, apply, dismiss, and stale-result invalidation. The extension keeps the existing World revision schema and writes only the existing ground offset and rotation fields. This dated approval extends Ground behavior without replacing the 2026-12-15 workspace, navigation, scale, location, spawn, or revision rules.

## ENT-WORLD-CALIBRATION

Authority: APPROVED

The route presents one selected Workspace World with an overview and a draft calibration state. It uses the selected World record and current saved revision; edits remain local to that World until saved.

## ENT-WORLD-REVISION

Authority: OBSERVED

A World revision is stored in Workspace World metadata and contains ground transform, scale, bounding box, GPS origin, spawn coordinates and collision status. The current validator and legacy revisions predate the full transform axes; missing new values must normalize to neutral offsets and rotations.

## Requirements

### REQ-WORLD-WORKSPACE

Authority: APPROVED

The World route presents a persistent dark calibration workspace with a fixed left rail, interactive 3D viewport, and right inspector. Overview is the default. Rail order is fixed: Overview, Ground, Scale, Location, Spawn. The viewport supports rotate, zoom and pan; Overview supports Visual/Collision display. Existing World actions and revision access remain available.

### REQ-WORLD-GROUND

Authority: APPROVED

Ground exposes Move and Rotate modes. Numeric controls and viewport manipulation update one draft transform: X/Y/Z position in meters and Roll/Pitch/Yaw in degrees. Auto-level sets the ground reference to the Z=0 plane. Draft changes are visible on the GLB immediately.

**2026-12-23 approved extension:** Ground includes a Z=0 intersection guide and rotates around the loaded model's bounding-box center while compensating position to keep that pivot fixed. Holding Shift snaps ring rotation to 15° increments; quick presets provide ±90° axis turns and a 180° flip. Height alignment uses one picked point and changes vertical offset only. Plane alignment uses three non-degenerate points; Vertical alignment uses two points to make their connecting edge vertical. Picked markers remain draggable and the preview updates before commit. Plane alignment faces the camera (or uses the upward-facing normal when no camera position is supplied), with an explicit Flip control. Heading is preserved by default; the optional P1→P2 as X axis control changes heading. Move P1 to origin anchors the first picked point at the world origin. A georeferenced alignment warns when its tilt change exceeds 10°. Applying an alignment is one revision edit; Reset and Escape retain their existing reset/cancel semantics. Auto-detection is an asynchronous suggestion: Preview is non-dirty, Apply commits its transform, and Dismiss clears it. A result is usable only while its World, asset, and transform inputs still match the current draft.

**2026-12-23 Ground controls repair:** Align to grid has mutually exclusive Auto and Manual workflows. Auto shows detector controls and applies the transform used by its preview. Manual keeps Plane (3), Vertical (2), and Height (1) point modes, starts picking only after an explicit Pick action, and retains its points when the workflow changes. Switching workflow stops active picking and preview; changing World or asset clears picks. Escape exits picking. The viewport gizmo uses World axes for translation and rotation, keeps the model-center pivot fixed during rotation, and provides XY/XZ/YZ plane handles whose omitted coordinate remains unchanged. Numeric angle edits preserve the other displayed angles.

**2026-12-23 Owner follow-up:** The Owner requested removal of Auto from Align to grid, including automatic ground detection and its status, suggestion, preview, apply, and dismiss controls. Plane, Vertical, and Height point modes are now the only Align to grid workflows. The Owner requested removing only the Z=0 slice legend from the Ground inspector, keeping its guide behavior. The Owner then requested a viewport gear below the navigation controls with two settings: `Ground intersection view` on by default and `Hide basemap` off by default. The Z=0 baseline grid remains visible with its standard colors; the grid-color setting was removed after the Owner reported no visible difference. The Owner also requested removing `Reset tilt & height` and its reset action; Position and Rotation fields, axis presets, and `Center on grid` remain. The intersection view colors model surfaces above Z=0 green, surfaces below Z=0 pink, and the cut line cyan. Hide basemap hides the tile underlay and GLB base-color textures while preserving model geometry and point picking. In Hide basemap mode, use a dark green model base with higher contrast green/pink intersection fills to match the supplied reference; preserve the original material colors and fill opacity when the setting is off. This supersedes the Auto-detection, Auto/Manual, inspector-legend, baseline-grid-setting, and reset-button requirements above; the picked-plane alignment preview remains.

### REQ-WORLD-SCALE

Authority: APPROVED

Scale allows the user to pick Point A and Point B on the loaded collision/visual mesh. It shows both model coordinates, their Euclidean distance, a real-world distance input, and real distance / model distance as the computed factor. The user can apply the computed factor or override it; applied scale is uniform on X, Y and Z.

### REQ-WORLD-LOCATION

Authority: APPROVED

Location stores latitude, longitude and true-north offset. Changes update the red north indicator and compass immediately. Defaults from the handoff are latitude 10.823123°, longitude 106.629712°, north offset 28°.

### REQ-WORLD-SPAWN

Authority: APPROVED

Spawn uses mesh ray-picking to set X/Y/Z and updates its marker and collision height status. Numeric editing updates the same draft coordinates. A warning remains visible when the spawn is above the collision surface.

### REQ-WORLD-REVISION

Authority: APPROVED

Every calibration edit marks the draft dirty. Reset restores the active step's last saved values. Save appends and persists a World revision and updates Overview. Changing rail item while dirty asks Save, Discard, or Cancel; Discard restores the saved draft, Cancel keeps the current step. Calibration fields added after this contract must normalize legacy revisions that lack those fields.

## Adjacent UI content observations

Authority: OBSERVED from the current World Management source on 2026-12-15; these labels document neighboring existing UI and do not add new product requirements.

- The World card uses Shared when sharedToWorkspace is true.
- The legacy ground candidate panel uses Floor for the selected candidate; the new calibration workspace indicates selection through button state and the candidate quality badge.

## Acceptance cases

### AC-WORLD-OVERVIEW

Authority: APPROVED

Manual procedure: Open /worlds/:worldId. The viewport shows the selected World with axes and spawn marker. Visual/Collision changes the displayed layer. Inspector displays World metadata, saved location/scale/spawn summary and mission usage that exists in local records. Export, Share/Sync, Edit and revision actions remain usable.

### AC-WORLD-GROUND

Authority: APPROVED

Manual procedure: Open Ground, change each position or rotation field and drag the World-axis Move/Rotate controls. The viewport and matching field update together. Translation on X/Y/Z preserves the other two coordinates; XY/XZ/YZ movement preserves the omitted coordinate. Rotation on each ring stays around its fixed World axis and compensates position around the model-center pivot. Numeric edits preserve the other two Euler fields. Auto-level returns vertical offset and tilt to the ground plane. Confirm the Z=0 guide and center-pivot compensation; Shift rotation snaps at 15° and quick axis/flip presets update the draft. Plane, Vertical, and Height point modes are available directly. Picking starts only after an explicit Pick action, and Escape exits picking. Height mode grounds one point without changing rotation. Plane mode rejects duplicate or near-collinear points, keeps the plane at Z=0, and anchors P1 unless Move P1 to origin is enabled; reversing point winding with the same camera-facing side yields the same upright plane. Vertical mode makes the selected edge vertical. Dragging a marker updates the preview, and Escape exits picking. Confirm heading stays unchanged by default and changes only when P1→P2 as X axis is enabled.

### AC-WORLD-SCALE

Authority: APPROVED

Pick two visible mesh points. Their coordinates and Euclidean distance appear. Enter a real distance; the factor updates and applies uniformly when accepted. Enter a manual factor; the viewport scale and summary update.

### AC-WORLD-LOCATION

Authority: APPROVED

Manual procedure: Change latitude, longitude and north offset. The input values, red north wedge/arrow and compass heading update in the same draft. Leave and return to the step without losing unsaved values.

### AC-WORLD-SPAWN

Authority: APPROVED

Manual procedure: Click the mesh and enter coordinates directly. The purple spawn marker and values remain synchronized. A mesh hit reports collision-surface height; a point above the surface shows the distance warning.

### AC-WORLD-REVISION

Authority: APPROVED

Manual procedure: Edit a field, select another rail item and exercise Cancel, Discard and Save. Reset restores last-saved values. Save appends a revision, clears dirty state, and Overview reflects it after route return and reload. Existing revisions remain readable when new transform fields are absent.

## Verification scope

- STATIC is required for schema normalization and type safety.
- RUNTIME is required for the rendered workspace and direct controls.
- SYSTEM is required because World editor state crosses the viewport, World revision store, and Overview route.
- The product-contract graph names these manual acceptance cases. No automated test is claimed by this contract.
