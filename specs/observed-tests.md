# Executable assertions

Each edge covers the named assertion only. Run the manual steps for remaining UI, persistence and integration branches.

## TEST-VIEW-PARSE

Authority: OBSERVED

Test title: `report and simulation suppress conflicting design views`

Assertion scope for AC-VIEW-PARSE: report and simulation suppress conflicting design views. See `tests/ontology-behaviors.test.cjs`.

## TEST-VIEW-QUERY

Authority: OBSERVED

Test title: `preview serialization removes stale view keys and retains unrelated parameters`

Assertion scope for AC-VIEW-QUERY: preview serialization removes stale view keys and retains unrelated parameters. See `tests/ontology-behaviors.test.cjs`.

## TEST-WIND-DIRECTION

Authority: OBSERVED

Test title: `wind azimuth conversion normalizes and round trips cardinal angles`

Assertion scope for AC-WIND-DIRECTION: wind azimuth conversion normalizes and round trips cardinal angles. See `tests/ontology-behaviors.test.cjs`.

## TEST-DOCUMENT-SAVE

Authority: OBSERVED

Test title: `commit, undo, redo, and save keep mission snapshots and dirty state consistent`

Assertion scope for AC-DOCUMENT-SAVE and AC-DOCUMENT-HISTORY: commit, undo, redo, save-baseline and dirty-marker behavior are consistent. Mission-load history reset is not asserted. See `tests/mission-document.test.cjs`.

## TEST-DOCUMENT-PREVIEW

Authority: OBSERVED

Test title: `preview commit stores the pre-preview snapshot as the undo entry`

Assertion scope for AC-DOCUMENT-PREVIEW: preview commit stores the pre-preview snapshot as the undo entry. See `tests/mission-document.test.cjs`.

## TEST-ROUTE-NORMALIZE

Authority: OBSERVED

Test title: `normalization drops empty Route metadata and repairs unknown route references`

Assertion scope for AC-ROUTE-NORMALIZE: normalization drops empty Route metadata and repairs unknown route references. See `tests/mission-sequence.test.cjs`.

## TEST-WAYPOINT-REORDER

Authority: OBSERVED

Test title: `reorder is a no-op for missing or unchanged waypoints and renumbers moves`

Assertion scope for AC-WAYPOINT-REORDER: reorder is a no-op for missing or unchanged waypoints and renumbers moves. See `tests/mission-sequence.test.cjs`.

## TEST-DRONE-HOME

Authority: OBSERVED

Test title: `setMissionDroneHome sets independent Home points, keeps worldHome for secondary, and round-trips Code JSON`

Assertion scope for AC-DRONE-HOME and AC-PER-DRONE-HOME-WORLD-LINK-SCOPE: Home points are independent; secondary edits preserve worldHome; primary edits update spawn and clear the link; per-drone Home values round-trip through Code. World picker selection and calibrated GLB transform resolution are not asserted. See `tests/mission-preview-fleet.test.cjs`.

## TEST-FLEET-PREVIEW

Authority: OBSERVED

Test title: `multi-drone preview keeps separate routes, shared Home/takeoff, and samples both drones`

Assertion scope for AC-FLEET-PREVIEW: with no explicit per-drone Home overrides, both generated preview subplans start from the Mission Home fallback; the test checks separate routes, assignments, sampled poses and rendered markers. It does not assert distinct explicit Homes or per-drone Home starts. The literal test title is retained as the exact test name, not a current shared-Home policy statement. See `tests/mission-preview-fleet.test.cjs`.

## TEST-FLEET-HOME-DEPARTURE

Authority: OBSERVED

Test title: `getMissionHomeDepartures returns one shared-Home target per assigned drone in sequence order`

Assertion scope for AC-FLEET-HOME-DEPARTURE: for the test fixture with no secondary Home override, the helper returns one target per assigned drone from the Mission Home fallback in sequence order. The test does not assert distinct explicit Home starts or browser-rendered connector updates after moving one drone's Home. The literal test title is retained as the exact test name, not a current shared-Home policy statement. See `tests/mission-preview-fleet.test.cjs`.

## TEST-FLEET-PERSIST

Authority: OBSERVED

Test title: `legacy missions normalize to a stable one-drone fleet without changing geometry`

Assertion scope for AC-FLEET-PERSIST: legacy missions normalize to a stable one-drone fleet without changing geometry. See `tests/mission-fleet.test.cjs`.

## TEST-FLEET-TRANSFER

Authority: OBSERVED

Test title: `transfers connect a drone's ordered subsequence and skip cross-drone adjacency`

Assertion scope for AC-FLEET-TRANSFER: transfers connect a drone's ordered subsequence and skip cross-drone adjacency. See `tests/mission-fleet.test.cjs`.

## TEST-FLEET-EDIT

Authority: OBSERVED

Test title: `fleet edits preserve local IDs and assignments while mirroring the primary`

Assertion scope for AC-FLEET-EDIT: fleet edits preserve local IDs and assignments while mirroring the primary. See `tests/mission-fleet.test.cjs`.

## TEST-WORLD-SCALE

Authority: OBSERVED

Test title: `scale measurement and bounding-box scaling are deterministic`

Assertion scope for AC-WORLD-SCALE and AC-WORLD-MEASURE: scale measurement and uniform bounding-box scaling are deterministic. Inspector input behavior and invalid manual-factor feedback are not asserted. See `tests/world-management.test.cjs`.

## TEST-INCLUSION-MEMBERSHIP

Authority: OBSERVED

Test title: `mixed fleet constrains only drones whose own Home is inside an Inclusion box`

Assertion scope for AC-INCLUSION-MEMBERSHIP: mixed fleet constrains only drones whose own Home is inside an Inclusion box. See `tests/inclusion-drone-isolation.test.cjs`.

## TEST-DEMO-ENTRY

Authority: OBSERVED

Test title: `public demo exit clears the local demo-entry state`

Assertion scope for AC-DEMO-ENTRY: public demo exit clears the local demo-entry state. See `tests/public-demo-auth-contract.test.cjs`.

## TEST-R3A-WORKSPACE-CREATE

Authority: OBSERVED

Test title: `workspace creation trims names, makes slugs unique, and persists active selection`

Assertion scope for AC-WORKSPACE-CREATE: Exercises real registry create/save/read functions with synthetic storage; checks trimming, collision suffix, Admin/Community defaults, Blank space, active selection, and empty-name rejection. Does not exercise switcher UI. See `tests/ontology-r3-a.test.cjs`.


## TEST-R3A-WORKSPACE-RENAME

Authority: OBSERVED

Test title: `workspace rename requires Admin and leaves state unchanged after rejected writes`

Assertion scope for AC-WORKSPACE-RENAME: Calls the real rename function; checks non-Admin and blank-name rejection and successful renamed registry state. Does not exercise dialog feedback or inactive-Workspace UI. See `tests/ontology-r3-a.test.cjs`.


## TEST-R3A-WORKSPACE-SWITCH

Authority: OBSERVED

Test title: `versioned stores and preference/workspace records round-trip through their established keys`

Assertion scope for AC-WORKSPACE-SWITCH: Checks active Workspace ID is saved and read using the established storage key. Project-list filtering and cross-Workspace Project opening remain untested. See `tests/storage-contracts.test.cjs`.


## TEST-R3A-SNAPSHOT-STORE

Authority: OBSERVED

Test title: `mission snapshot save updates the matching record, clone identity, and storage failure result`

Assertion scope for AC-SNAPSHOT-STORE and AC-MISSION-CLONE: Checks matching snapshot metadata/data update, sibling Mission preservation, missing-ID failure, clone snapshot ID/name rewrite, and failed storage result. Clone target selection, insertion action, clone flags, and Studio dirty-state UI remain untested. See `tests/ontology-r3-a.test.cjs`.


## TEST-R3A-MODEL-DELETE-FAILURE

Authority: OBSERVED

Test title: `failed AI model delete keeps the pending ID`

Assertion scope for AC-AI-MODEL-REMOVAL-STORAGE-FAILURE-KEEPS-CONFIRMATION: Checks a false persistence result does not clear the pending model deletion ID. Resource-store failure and access recheck are outside this action test. See `tests/library-resource-editors.test.cjs`.


## TEST-R3A-MODEL-IMPORT-PERSIST

Authority: OBSERVED

Test title: `AI model import selects the imported category only after persistence succeeds`

Assertion scope for AC-MODEL-IMPORT: Checks import invokes persistence and selects the imported category only after success. ZIP/name validation and absence of package bytes are not covered. See `tests/library-resource-editors.test.cjs`.


## TEST-R3A-MEMBER-ATOMIC

Authority: OBSERVED

Test title: `workspace member writes enforce role and protected-owner rules and fail atomically`

Assertion scope for AC-WORKSPACE-MEMBER-STORAGE-FAILURE-IS-ATOMIC: Calls real member functions with synthetic data; checks Admin gate, duplicate email rejection, Owner protection, successful add persistence, storage failure error, and unchanged caller list. See `tests/ontology-r3-a.test.cjs`.


## TEST-R3B-REMOVE-DRONE

Authority: OBSERVED

Test title: `removing a drone clears only its block assignments and rejects last or unknown members`

Assertion scope for AC-REMOVE-DRONE-CLEARS-BLOCK-ASSIGNMENTS: Asserts only matching Route assignments become Unassigned, other assignments and waypoint geometry remain, and last/unknown member removals are no-ops. See `tests/ontology-r3-b.test.cjs`.


## TEST-R3B-PROMOTE-DRONE

Authority: OBSERVED

Test title: `promoting a fleet member changes primary mirrors without rewriting block assignments`

Assertion scope for AC-PROMOTE-FLEET-MEMBER-TO-PRIMARY: Asserts promoted drone order and vehicle/droneId mirrors while preserving Route assignment IDs and waypoint data. See `tests/ontology-r3-b.test.cjs`.


## TEST-R3B-INVALID-ASSIGNMENT

Authority: OBSERVED

Test title: `invalid fleet assignments become Unassigned and missing blocks remain unchanged`

Assertion scope for AC-INVALID-BLOCK-ASSIGNMENT-BECOMES-UNASSIGNED: Asserts an unknown drone ID stores null for an existing Route and unknown Route/Area IDs preserve the original mission. See `tests/ontology-r3-b.test.cjs`.


## TEST-R3B-AREA-ORDER

Authority: OBSERVED

Test title: `regeneration keeps authored waypoints and places generated Area points in sequence`

Assertion scope for AC-AREA-GENERATE: Asserts authored waypoints remain and generated Area points follow Route/Area sequence order. See `tests/domain-generation.test.cjs`.


## TEST-R3B-AREA-IDS

Authority: OBSERVED

Test title: `regeneration reuses generated waypoint IDs at unchanged positions`

Assertion scope for AC-AREA-GENERATE: Asserts matching generated Area points retain stable waypoint IDs. Does not exercise all action or altitude override retention branches. See `tests/domain-generation.test.cjs`.


## TEST-R3B-MISSION-VALIDATION

Authority: OBSERVED

Test title: `validation distinguishes blocking errors from action warnings`

Assertion scope for AC-MISSION-VALIDATION: Asserts empty and malformed-Area errors, Area target identity, no-action warning level, and simGate error-versus-warning behavior. Other zone/assignment issue variants remain outside this case. See `tests/ontology-r3-b.test.cjs`.


## TEST-R3B-CODE-JSON

Authority: OBSERVED

Test title: `Mission JSON export retains mission geometry and action fields and import rejects invalid JSON`

Assertion scope for AC-CODE-EXPORT and AC-CODE-APPLY: Asserts JSON fields for name, block sequence, waypoint action and assignment, valid import and malformed JSON rejection. UI error rendering, no-commit state, and 2D regeneration are not covered. See `tests/ontology-r3-b.test.cjs`.


## TEST-R3B-HOME-2D

Authority: OBSERVED

Test title: `2D Home placement accepts distant finite picks while 3D keeps the per-axis limit`

Assertion scope for AC-HOME-2D-UNBOUNDED: Runs the real scene click flow with synthetic geographic picks beyond 2 km; asserts 2D Home emits coordinates and snapped elevation while the equivalent 3D pick is rejected. See `tests/ontology-r3-b.test.cjs`.


## TEST-R3B-ROUTE-2D

Authority: OBSERVED

Test title: `2D Route placement accepts distant finite picks while 3D keeps the per-axis limit`

Assertion scope for AC-2D-GEOMETRY-UNBOUNDED: Runs the real scene click flow with synthetic route picks beyond 2 km; asserts 2D accepts the finite point and equivalent 3D pick is rejected. Other tools and drag edits are not covered. See `tests/ontology-r3-b.test.cjs`.


## TEST-R3B-EXCLUSION-READINESS

Authority: OBSERVED

Test title: `unresolved recipe stays valid but never becomes ready or falls back to scalar volume`

Assertion scope for AC-ZONE-VALIDATION: Asserts unresolved placed Exclusion remains structurally valid but cannot become ready and does not use scalar fallback. Full user-facing targeted validation and take-off issue display are not covered. See `tests/exclusion-placement-record.test.cjs`.


## TEST-R3C-FLEET-SIMULATION

Authority: OBSERVED

Test title: `fleet plans use independent assigned sequences on one longest-duration clock`

Assertion scope for AC-FLEET-SIMULATION: Each assigned drone gets its own sequence and sampled telemetry; run duration is the longest sub-plan duration. Does not exercise the live clock or rendered controls. See `tests/simulation-fleet.test.cjs`.


## TEST-R3C-FLEET-FAILURE

Authority: OBSERVED

Test title: `mock fleet failure is scoped to one drone while the longer plan continues`

Assertion scope for AC-FLEET-FAILURE: An injected mock failure marks the targeted drone failed while the longer independent plan continues. Does not verify rendered event log or UI error presentation. See `tests/simulation-fleet.test.cjs`.


## TEST-R3C-KEYBOARD-CANCEL

Authority: OBSERVED

Test title: `Escape cancels an active edit drag before an unfinished drawing`

Assertion scope for AC-KEYBOARD-CANCEL: Asserts Escape prioritizes active edit-drag cancellation over unfinished drawing cancellation. Sibling typing/overlay precedence is not included in this assertion. See `tests/escape-priority.test.cjs`.


## TEST-R3C-REPORT-PATH

Authority: OBSERVED

Test title: `report paths keep run-relative files and redact other absolute locations`

Assertion scope for AC-REPORT-PATH: Run-relative artifacts retain their path under runs, while non-run absolute paths reduce to a basename; sample URI path is also covered. Does not verify the file details panel. See `tests/ontology-r3-c.test.cjs`.


## TEST-R3C-REPORT-CAPTURE

Authority: OBSERVED

Test title: `report capture events include recording boundaries and exclude outside captures`

Assertion scope for AC-REPORT-CAPTURE: Capture events include both recording endpoints, retain an in-range sample, exclude outside captures, and return no events when start time is unavailable. Does not verify synchronized video playback. See `tests/ontology-r3-c.test.cjs`.


## TEST-R3C-REPORT-NAVIGATION

Authority: OBSERVED

Test title: `Mission Insights tab URLs preserve run context and restore valid tab selection`

Assertion scope for AC-REPORT-NAVIGATION: Tab query serialization retains run context/unrelated parameters, parsing restores a valid tab, unknown tabs fall back to Overview, and report href preserves hash. Back/Forward and clipboard toasts remain untested. See `tests/ontology-r3-c.test.cjs`.


## TEST-NAV-ROUTES

Authority: OBSERVED

Test title: `navigation routes resolve Logs, Learn, Download, and both Docs aliases`

Assertion scope for AC-DOCS-EMPTY: The route parser maps `/docs` and `/documentation` to the Docs section. This does not verify Docs empty-state rendering or the Back to Home fallback. See `tests/ontology-navigation.test.cjs`.


## TEST-NAV-FLY

Authority: OBSERVED

Test title: `Fly renders the in-development state without live telemetry controls`

Assertion scope for AC-FLY-PLACEHOLDER: Server-rendered `StudioMapOverlays` Fly branch contains the in-development and no-live-telemetry copy and omits known live-flight control labels. Browser navigation and interaction are not covered. See `tests/ontology-navigation.test.cjs`.


## TEST-NAV-LEARN

Authority: OBSERVED

Test title: `Learn renders both configured resources as new-tab links`

Assertion scope for AC-LEARN-LINKS: Server-rendered `LearnPage` contains the two configured resource hrefs with `_blank` targets. The empty-state path, activation, and external destinations are not covered. See `tests/ontology-navigation.test.cjs`.


## TEST-NAV-LOGS

Authority: OBSERVED

Test title: `Logs renders its upload analysis content`

Assertion scope for AC-LOGS: Server-rendered `LogAnalysisPageContent` contains the flight-log upload region, `.ulg` guidance, and choose-file control. The Library heading wrapper and upload interaction are not covered. See `tests/ontology-navigation.test.cjs`.


## TEST-NAV-DOWNLOAD

Authority: OBSERVED

Test title: `Download target buttons preserve enabled and disabled target states`

Assertion scope for AC-DOWNLOAD-AVAILABILITY: Server-rendered buttons reflect enabled and disabled targets from checked-in platform data and identify the selected enabled target. No target click or artifact download was attempted. See `tests/ontology-navigation.test.cjs`.

