# Create Mission · World 2D setup

**Feature:** F166 · **Task:** T-804 · **Status:** IN_PROGRESS · **Evidence:** Static/unit checks are recorded in T-804 task evidence; rendered/browser checks A1–A8 remain NOT_RUN.

Authority: Owner-authorized implementation request dated 2026-12-29, applying the Owner-approved UX direction in `docs/world-2d-ux-plan.md` R1. The plan labels exact layout and radius values as proposals; T-804 selects those values within the approved direction and does not claim a separate Owner decision.

This contract describes the Create Mission → World → 2D setup. It preserves the existing General → World → Drone flow, World 3D, Library import, GEDTM30 API and attribution, map search behavior, storage isolation, and legacy mission opening.

## DEC-WORLD-2D-IMPLEMENTATION

Authority: APPROVED

Owner authorized implementation of plan R1 on 2026-12-29. The approved direction is the map-first World 2D wizard in the linked plan. T-804 selects the plan's proposed 55/45 desktop split and 2 km / 500–5,000 m / 100 m GEDTM30 radius values, and freezes the plan's stated behavior as the implementation contract. This authorizes the isolated implementation worktree only; it does not authorize commit, push, deploy, or integration into target `main`.

## F166

Authority: APPROVED

Mission designers create a local 2D Mission by choosing its origin, optional map features, and exactly one valid terrain state. A single shared map shows the selected origin and applicable footprints. Import map data replaces the wizard's right panel while retaining that map and the same Dialog. The saved Mission reopens with its creation-time origin and active terrain choice.

**Entry:** Library → selected Project → Create Mission → World → 2D.

**Prerequisites:** a selected Project and a valid World 2D flow. Map data is optional. A user-selected map origin, valid coordinate pair, or search result is explicit; an initial camera center is not.

**Exclusions:** DEM mosaics, source fallback caches, flight-path coverage claims, map library redesign, shared package changes, and changes to World 3D.

## REQ-WORLD-2D-LOCATION

Authority: APPROVED

The wizard keeps one canonical WGS84 origin across map, coordinate fields, terrain preparation, and the created Mission. A click, chosen search result, or valid coordinate pair selects an origin; panning or zooming changes only camera state. Incomplete or invalid coordinate input remains a string draft, reports an adjacent error, and blocks Next without coercing blank input to zero. Accept finite coordinates with latitude `[-85, 85]` and longitude `[-180, 180]`; normalize committed values to six decimal places. If no user origin exists, use the selected map scene center, then active DEM center, then the existing default origin. Preserve an explicit origin when map data or terrain changes; replacing it with a dataset center requires the explicit “Use dataset center” action. Persist the creation-time origin with the Library Mission and snapshot. On reopen, prefer the saved snapshot origin, then the Library origin, then a legacy map-scene / terrain center, then the existing default. Never let layer attachment move a saved origin.

**Source:** `docs/world-2d-ux-plan.md` §§2–3, 6, 9; selected values and precedence are frozen for T-804 in `agents/task-work/T-804/G1-UX-API.md`.

### AC-WORLD-2D-LOCATION

Authority: APPROVED

Manual procedure: In a disposable Project, create a 2D Mission with Flat. Select a location by search, map click, then valid latitude/longitude entry in separate runs. Pan and zoom after selecting a point. Try an empty, partial, non-finite, and out-of-range coordinate. Create and reopen the Mission.

**Expected:** Each explicit selection synchronizes the marker and both coordinate values; pan and zoom do not change the origin. Invalid input shows a local error and blocks Next; an empty field is not stored as zero. The saved/reopened origin matches the final selected point to six decimal places, and Flat stores no terrain layer or coverage ID.

## REQ-WORLD-2D-TERRAIN

Authority: APPROVED

With no valid map-data DEM, the user explicitly chooses GEDTM30, Upload file, or Flat. Do not silently select Flat. GEDTM30 uses the selected 2 km radius default, 500–5,000 m range, and 100 m step; changing origin or radius invalidates ready coverage and starts no request. Only Prepare requests data. Upload accepts one readable GeoTIFF/COG with a valid DEM and a valid sample at the selected origin. A valid DEM embedded in the selected scene wins over a shared dataset DEM; never use another scene's DEM. While a map DEM is active, hide the independent source picker, terrain uploader, and Prepare. Keep the prior independent choice as an inactive candidate; when the map DEM disappears, restore it only if it remains valid for the current origin and settings (Flat, uploaded DEM covering the origin, or saved GEDTM30 matching origin and radius). Otherwise require a new choice. If the map DEM disappears and that candidate is no longer valid, clear active terrain and require a fresh explicit selection; never silently keep an invalid GEDTM30 or upload. Check terrain coverage and a valid elevation sample only at the selected center during creation; a map-feature extent miss is informational. Next is available only for a valid location, a satisfied terrain state, and no relevant pending operation. Generation checks prevent stale requests or saves from changing current state. A saved mission reopens with its saved origin and selected terrain reference; a changed source clears incompatible readiness. Preserve World 3D behavior.

**Source:** `docs/world-2d-ux-plan.md` §§2–3, 5–6, 9; selected values and transition rules are frozen for T-804 in `agents/task-work/T-804/G1-UX-API.md`.

### AC-WORLD-2D-GEDTM30

Authority: APPROVED

Manual procedure: Select a valid origin, select GEDTM30, prepare at 2 km, then repeat with 500 m and 5,000 m. Change center and radius after readiness. Reopen a successfully created Mission.

**Expected:** Map features stay available and the map shows the origin and current GEDTM30 circle. Prepare sends the current center/radius only when activated. Ready state appears after validation and save; center/radius changes clear ready state and its ID without triggering a request. Reopen restores the origin and matching persisted GEDTM30 ID/grid/center.

### AC-WORLD-2D-STALE-REQUEST

Authority: APPROVED

Manual procedure: Cause a 503, retry, change the radius while fetch is pending, switch terrain source while save is pending, and cause the local terrain save to reject. Resolve old and new promises in both orders.

**Expected:** Errors are actionable and retryable. Next remains blocked until current work validates and saves. Old fetch/save results cannot replace current source, readiness, error, or coverage ID. A failed save does not leave an unsaved terrain state eligible.

### AC-WORLD-2D-UPLOAD

Authority: APPROVED

Manual procedure: Upload a valid DEM, an unreadable or unsupported file, and a readable file whose bounds exclude the selected origin. Inspect metadata, replace/remove, then select Flat.

**Expected:** Only a valid file with a sample at the selected origin is eligible. Bounds and provenance name the uploaded source. Invalid or uncovered data shows a local error. Remove/Flat clears the uploaded reference and any incompatible grid; GEDTM30 is not called by upload behavior.

### AC-WORLD-2D-MAP-DEM

Authority: APPROVED

Manual procedure: Use datasets containing a shared DEM, scenes A and B with distinct DEMs, a scene with no DEM, and a feature-only dataset. Change scenes and datasets quickly enough to produce out-of-order loads. Inspect the active terrain and request log.

**Expected:** The selected scene DEM wins, then the shared dataset DEM, then none; another scene's DEM is never used. With a valid active map DEM, source choices, standalone upload, and Prepare are absent, and no new GEDTM30 request or coverage ID is created. A DEM that cannot provide a valid selected-center sample blocks Next without falling back to Flat. If a map DEM is removed, restore the prior independent choice only while its current signature and origin coverage remain valid; otherwise require a new choice. Reopen restores the same active source.

## REQ-WORLD-2D-IMPORT

Authority: APPROVED

Expose an “Import map data” action beside the dataset selector in configure mode. It opens import in the existing wizard Dialog: keep the one shared map mounted, replace the right panel, and lock step navigation, World type changes, and Mission submit. Keep existing parsers and limits: 25 MB per file, 50 MB total, 100 files, and sample map data. Require a dataset name and at least one non-empty map-feature layer; a DEM-only import is rejected and directs the user to Terrain → Upload file. Preview included layers on the same map. Cancel, Back, and Escape close a nested popup first, then restore the configuration draft, camera, and focus; Escape must not close the outer wizard in that event. Save once. If saving succeeds but reload fails, retry reload by saved ID. On success select the returned dataset, resolve scene/DEM, return to configure mode, and focus its selector. Keep the Library Drawer flow working through the shared import body.

**Source:** `docs/world-2d-ux-plan.md` §§2, 4–6, 9; file limits and current import validation were inspected in the T-804 G0 baseline and source.

### AC-WORLD-2D-IMPORT

Authority: APPROVED

Manual procedure: Import the sample dataset and a valid file set in World 2D. Try duplicate, unreadable, oversized, over-count, unnamed, and DEM-only inputs. Cancel after changing the draft and camera. Cause save failure and reload failure, then retry. Complete a successful import. Separately use Library → Import map data.

**Expected:** One Dialog and map remain; preview uses that map. The documented limits apply and invalid submissions identify a fix. At least one non-empty feature layer is required. Cancel restores the draft, camera, and focus. A save failure retains the import draft; a reload retry uses the saved ID; repeated activation creates one dataset. Success selects it and returns focus to its control. Library import remains available in its Drawer.

## AC-WORLD-2D-RESTORE

Authority: APPROVED

Manual procedure: Create with a user-selected origin different from the map dataset center and each terrain center. Save and reopen Flat, GEDTM30, uploaded-terrain, and map-DEM missions. Return to the World step, switch 2D → 3D → 2D, and open a legacy mission without a persisted origin.

**Expected:** The saved user origin remains the origin after save, reopen, layer attachment, and 2D return. The precedence is saved snapshot, Library origin, legacy layer center, then existing default. 3D receives no 2D terrain or origin state and existing 3D controls/import continue to work.

## AC-WORLD-2D-ACCESSIBILITY

Authority: APPROVED

Manual procedure: Complete location, source selection, terrain upload, and import using keyboard only. Exercise Escape in import and a nested popup. Inspect the desktop and narrow layout at supported zoom levels in light and dark themes.

**Expected:** Controls have accessible names and visible focus, radio/slider behavior works by keyboard, local errors are associated with fields, and async status is announced. Focus returns to the correct control after cancel/success. At narrow widths, reading order is search → map → Location → Map features → Terrain, no horizontal overflow appears, the footer remains reachable, and no inactive control remains in tab order.
