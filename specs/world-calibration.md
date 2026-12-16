# F005 — World detail and calibration workspace

## Source

**Authority:** APPROVED by the Owner's direct implementation request on 2026-12-15, with the supplied “SkyTrack — 3D World Management & Calibration UI/UX Specification” as the interaction and data handoff. The linked Figma World Management screens are the visual reference: [World Management](https://www.figma.com/design/of3ahNcswHjTohleT3V4UB/-D--02.04.-World-Management?node-id=10001-441&t=jzZpTOXMiOoaW11I-4).

**Precedence:** Existing World revision and GLB storage contracts remain authoritative for compatibility. The handoff defines behavior and initial values. Figma defines panel, viewport, toolbar, and status-bar composition. On 2026-12-15, the Owner chose the handoff navigation order **Overview → Ground → Scale → Location → Spawn** over the different order shown in the Figma rail.

## User goal

Inspect an imported 3D World, calibrate its transform, scale, geospatial origin and drone spawn point, then save a revision for the World and its existing mission consumers.

## DEC-WORLD-CALIBRATION

Authority: APPROVED

On 2026-12-15, the Owner requested implementation of the supplied World detail/calibration handoff and Figma design in the standalone Mission Studio. The Owner selected the handoff's strict navigation order, Overview → Ground → Scale → Location → Spawn, where the Figma rail shows a different step order.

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

Open /worlds/:worldId. The viewport shows the selected World with axes and spawn marker. Visual/Collision changes the displayed layer. Inspector displays World metadata, saved location/scale/spawn summary and mission usage that exists in local records. Export, Share/Sync, Edit and revision actions remain usable.

### AC-WORLD-GROUND

Authority: APPROVED

Open Ground, change each position or rotation field and drag Move/Rotate controls. The viewport and matching field update together. Auto-level returns vertical offset and tilt to the ground plane.

### AC-WORLD-SCALE

Authority: APPROVED

Pick two visible mesh points. Their coordinates and Euclidean distance appear. Enter a real distance; the factor updates and applies uniformly when accepted. Enter a manual factor; the viewport scale and summary update.

### AC-WORLD-LOCATION

Authority: APPROVED

Change latitude, longitude and north offset. The input values, red north wedge/arrow and compass heading update in the same draft. Leave and return to the step without losing unsaved values.

### AC-WORLD-SPAWN

Authority: APPROVED

Click the mesh and enter coordinates directly. The purple spawn marker and values remain synchronized. A mesh hit reports collision-surface height; a point above the surface shows the distance warning.

### AC-WORLD-REVISION

Authority: APPROVED

Edit a field, select another rail item and exercise Cancel, Discard and Save. Reset restores last-saved values. Save appends a revision, clears dirty state, and Overview reflects it after route return and reload. Existing revisions remain readable when new transform fields are absent.

## Verification scope

- STATIC is required for schema normalization and type safety.
- RUNTIME is required for the rendered workspace and direct controls.
- SYSTEM is required because World editor state crosses the viewport, World revision store, and Overview route.
- The product-contract graph names these manual acceptance cases. No automated test is claimed by this contract.
