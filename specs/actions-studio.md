# Studio action census supplement

**Authority:** OBSERVED source behavior only, static inspection on 2026-12-26. These records describe reachable controls and handler branches; they do not imply runtime acceptance or product policy beyond the approved fleet contracts. Use disposable local missions for procedures. G1 approved per-drone Home policy separately; its implementation compliance remains open.

## REQ-STUDIO-BASEMAP

Authority: OBSERVED

In Design, the Basemap settings picker is exposed for 2D missions and selecting a style calls the scene basemap change path. The picker is not rendered for non-2D missions.

Source: `src/features/studio/studio-map-controls.tsx:426-469` · F150.

## AC-STUDIO-BASEMAP-SELECTION

Authority: OBSERVED

Manual procedure: Open Design for a 2D mission, open Basemap settings, select each available style, then inspect the selected tile/map. Repeat on a non-2D mission.

Expected: Each selected style is passed through `onBasemapStyleChange`; no Basemap settings popover is exposed for non-2D missions. Persistence across reload is not asserted by this source contract.

## REQ-STUDIO-PHOTO-MARKERS

Authority: OBSERVED

Map display settings expose a Photo capture markers checkbox whose state is controlled by `showPhotoMarkers` and whose changes call `onShowPhotoMarkersChange`.

Source: `src/features/studio/studio-map-controls.tsx:329-341` · F151.

## AC-STUDIO-PHOTO-MARKER-VISIBILITY

Authority: OBSERVED

Manual procedure: In Design, open Map display, toggle Photo capture markers both directions and inspect the map.

Expected: The checkbox follows `showPhotoMarkers` and reports the toggled boolean through the callback; verify marker visibility against the scene before claiming its rendered effect.

## REQ-STUDIO-CAMERA-FOOTPRINT

Authority: OBSERVED

Map display settings expose a Camera capture footprint checkbox. When enabled, a Footprint opacity slider appears, with values 10–80 in steps of 1, and reports finite numeric values through the opacity callback.

Source: `src/features/studio/studio-map-controls.tsx:354-399` · F152.

## AC-STUDIO-CAMERA-FOOTPRINT-VISIBILITY-OPACITY

Authority: OBSERVED

Manual procedure: Toggle Camera capture footprint on and off; while on, change opacity to the lower and upper bounds and an intermediate value.

Expected: The opacity control is present only while the footprint is enabled, displays the current percentage, and calls the callback for finite selected values within 10–80. Confirm the rendered footprint effect separately.

## REQ-STUDIO-MAP-IMAGE

Authority: OBSERVED

Map display settings offer Download map image. The action requests a scene image and announces either transparent PNG success or download failure.

Source: `src/features/studio/studio-map-controls.tsx:401-419` · F153.

## AC-STUDIO-MAP-IMAGE-DOWNLOAD

Authority: OBSERVED

Manual procedure: Trigger Download map image once when `sceneRef.current.downloadMapImage()` succeeds and once when it returns false or the scene ref is unavailable.

Expected: Success announces “Map image downloaded as a transparent PNG.”; failure announces “Map image could not be downloaded.” No external upload is initiated by this handler.

## REQ-STUDIO-MISSION-SETTINGS

Authority: OBSERVED

The Design Mission settings card collapses/expands. Expanded controls allow a take-off altitude draft (minimum 0, 0.01 step) committed on blur and Safety options selection (`obstacle`, `privacy`, `off`). Same/unsupported safety selections return without an update.

Source: `src/features/design/panels/mission-settings-card.tsx:100-105,141-205` · F154.

## AC-STUDIO-MISSION-SETTINGS-CONTROLS

Authority: OBSERVED

Manual procedure: Collapse and expand settings; enter a changed non-negative altitude and blur; attempt a negative value; choose each safety option and reselect the current option.

Expected: Collapse changes field visibility. Changed altitude calls mission update and announces the formatted value and unit. Safety choices call mission update with “Safety options updated.”; reselecting the same option does not. The numeric field declares minimum 0 and step 0.01. No persistence or safety-mode simulation result is claimed here.

## REQ-STUDIO-WAYPOINT-ACTIONS

Authority: OBSERVED

Waypoint action insertion offers Stop & Turn, Photo, Video start, Video stop, LiDAR scan, and Gimbal angle at a selected insertion index. Existing actions can be moved, duration-edited where supported, or deleted through callbacks.

Source: `src/features/design/sequence/sequence-action-controls.tsx:57-64,145-190,303-321,345-364,417-475` · F155.

## AC-STUDIO-WAYPOINT-ACTION-EDITING

Authority: OBSERVED

Manual procedure: On an authored Route waypoint insert each offered action; move an action before/after another; edit Stop & Turn duration; delete an action; undo and redo committed edits.

Expected: Insert callback receives waypoint, index and selected kind; drag callback receives action source and destination; duration commit is available for Stop & Turn; delete callback targets the selected action. Check document history at each commit. No unobserved action parameters or duration bounds are prescribed.

## REQ-STUDIO-GIMBAL-EDIT

Authority: OBSERVED

Gimbal angle actions can expand/collapse their editor. The editor previews and commits roll, pitch and yaw values through separate callbacks; its first expansion focuses the waypoint/action. The action can be removed.

Source: `src/features/design/sequence/sequence-action-controls.tsx:424-463` · F156.

## AC-STUDIO-GIMBAL-ACTION-EDITING

Authority: OBSERVED

Manual procedure: Expand a Gimbal angle action, edit each displayed angle, compare preview and committed callbacks, collapse/reopen and remove the action.

Expected: Expansion invokes focus on the associated waypoint/action; preview values reach the preview callback; committed values reach the commit callback; removal calls delete for that action. This AC does not infer numeric limits.

## REQ-STUDIO-PYTHON-DRAFT

Authority: OBSERVED

Code view switches between Python and JSON. Python text is a local draft and does not execute or update the visual mission.

Source: `src/features/design/panels/code-inspector-panel.tsx:35-50,80-85`; `src/features/design/panels/python-editor.tsx:89-96,144` · F157.

## AC-STUDIO-PYTHON-CODE-DRAFT

Authority: OBSERVED

Manual procedure: Open Code, select Python, edit text and inspect the visual mission. Switch to JSON and back; reload only as an exploratory probe.

Expected: Python accepts editable draft text and has no execution/apply action; editing Python does not update the visual Mission. Draft retention across mode switching/reload is not specified unless verified from its state owner.

## REQ-STUDIO-SIMULATION-EVENT-FOCUS

Authority: OBSERVED

Simulation Events rows invoke event selection. The handler focuses/selects a waypoint only when event `seq` is numeric and resolves to a current waypoint; otherwise it does not make that selection.

Source: `src/features/simulation/simulation-panel.tsx:288-318`; `src/features/studio/use-studio-simulation-event-focus.ts:25-39` · F158.

## AC-STUDIO-SIMULATION-EVENT-FOCUS

Authority: OBSERVED

Manual procedure: Select an event with a sequence matching a waypoint, one with no numeric sequence, and one whose numeric sequence has no matching waypoint.

Expected: Matching event selects and focuses its waypoint and announces the focused sequence; nonmatching events do not change selection through this handler.

## REQ-STUDIO-SIMULATION-CONSOLE

Authority: OBSERVED

Simulation Console tab is exposed only when `showConsole` is true. An empty log presents a start-run prompt; log entries display formatted seconds and text.

Source: `src/features/simulation/simulation-panel.tsx:188-194,324-344` · F159.

## AC-STUDIO-SIMULATION-CONSOLE

Authority: OBSERVED

Manual procedure: Inspect Simulation with console hidden and shown; in the shown state inspect empty log then one or more entries.

Expected: Console tab is absent when hidden; empty state says “Start a run to view console output.”; each entry displays time to one decimal place followed by its text.

## REQ-INSIGHTS-TIMELINE-CONTROLS

Authority: OBSERVED

Mission Insights replay controls expose timeline scrubbing, Play/Pause, Back 10 seconds, Forward 10 seconds and speed selection. A play request at the end seeks to zero before resuming. The page clamps requested replay time to timeline bounds.

Source: `src/features/mission-insights/mission-insights-replay-controls.tsx:90-163`; `src/features/mission-insights/mission-insights-page.tsx:128-141` · F160.

## AC-INSIGHTS-REPLAY-DIRECT-CONTROLS

Authority: OBSERVED

Manual procedure: Scrub to an interior time and both ends; play/pause; use each 10-second seek at the start and end; pause at end then play.

Expected: Scrub and skips remain in `[0, maxTime]`; play toggles to pause, pause toggles to play, and playing from the end seeks to zero. Speed/end-duration behavior remains covered by `AC-INSIGHTS-REPLAY-SPEED-AND-END-STATE`.

## REQ-INSIGHTS-TIMELINE-VIEWS

Authority: OBSERVED

Timeline tab has Actions and Events views. A selected issue request switches the view to Events. Overview issue navigation sets the selected issue, increments its request and navigates to Timeline.

Source: `src/features/mission-insights/mission-insights-report-timeline.tsx:29-48`; `src/features/mission-insights/mission-insights-report-tabs.tsx:75-83` · F161.

## AC-INSIGHTS-TIMELINE-VIEW-SWITCHING

Authority: OBSERVED

Manual procedure: Switch Actions/Events; from Overview activate “View event in Timeline” for an issue.

Expected: The explicit view toggle changes its selected panel; Overview navigation selects the issue, opens Timeline and selects Events. Event result search/filter/seek remains covered by `AC-INSIGHTS-PLANNER-EVENT-SEARCH-FILTER-AND-SEEK`.

## REQ-INSIGHTS-RAW-JSON

Authority: OBSERVED

Raw JSON tab renders formatted JSON for the current report and offers a tab-local Download action that serializes the report as formatted JSON.

Source: `src/features/mission-insights/mission-insights-report-raw-json.tsx:16-58` · F162.

## AC-INSIGHTS-RAW-JSON-VIEW-DOWNLOAD

Authority: OBSERVED

Manual procedure: Open Raw JSON and compare displayed content to the selected report object; invoke its Download action.

Expected: Display/download are based on the current report; the download payload is `JSON.stringify(report, null, 2)`. Verify generated filename and browser download result before asserting them.

## REQ-INSIGHTS-AI-MODELS

Authority: OBSERVED

AI Models tab derives model rows from report model-call data, supports copy of an input path, and provides navigation from an action to its related Timeline item.

Source: `src/features/mission-insights/mission-insights-report-ai-models.tsx:25-63,200-225,450-505` · F163.

## AC-INSIGHTS-AI-MODEL-REPORT

Authority: OBSERVED

Manual procedure: Open AI Models for a sample with model calls and for one with none; copy an input path; navigate an action to Timeline.

Expected: Rows derive from report model calls, the empty case is represented, copy reports success/failure state, and the action navigation opens Timeline. Verify exact field rendering and clipboard/browser outcomes before extending this contract.

## REQ-INSIGHTS-MISSION-LOGIC

Authority: OBSERVED

Mission Logic tab displays the selected sample's mission logic source and exposes Apply to Mission Design, Download and Copy actions.

Source: `src/features/mission-insights/mission-insights-report-logic.tsx:28-89` · F164.

## AC-INSIGHTS-MISSION-LOGIC-ACTIONS

Authority: OBSERVED

Manual procedure: Open Mission Logic for samples whose logic formats vary; inspect source/metadata; invoke Copy, Download and Apply to Mission Design separately.

Expected: The tab renders source for the selected sample and each control invokes its associated handler. Confirm exact download/copy feedback and Apply navigation/mission effects with handler/runtime evidence before asserting outcome.

## R11/G1 reconciliations

- `F011` is now aligned with `REQ-FLEET-PREVIEW`: each drone starts from effective Home (explicit Home or Mission Home fallback), on a shared clock and shared take-off altitude. Browser/runtime compliance remains unverified.
- `F012` and `REQ-FLEET-HOME-DEPARTURE` use each drone's effective Home. Source/contract probes remain required for distinct connector rendering.
- `AC-ROUTE-NORMALIZE` asks to reorder Route/Area blocks, but `src/features/design/sequence/design-sequence-blocks.tsx:132-174,177-239` only renders the existing `visibleSequence` into cards and passes waypoint/action callbacks; no block reorder action was found. This is an implementation/spec discrepancy, not a new behavior claim. Integrator instruction: retain the approved/observed intended contract as unresolved implementation scope; do not describe block reorder as reachable/implemented until source or runtime evidence finds the action. No new feature ID is added for an unavailable action.
- Mission settings, basemap/display, action editing, Python, Events/Console and Insights probes above are source-backed but not runtime tested.


## REQ-STUDIO-SCENE-VALIDATION-ALERTS

Authority: OBSERVED

Studio scene action announcements whose message matches the current validation/error classifier are shown in a dedicated toast host. A new matching announcement closes the previous active validation toast and shows the new message for 6.5 seconds. The announcement sequence is part of the effect dependencies, so an identical repeated message retriggers the toast. Messages outside the classifier do not create this validation toast.

Source: `src/features/studio/use-studio-chrome-state.ts:29-35,63-66`; `src/features/studio/use-studio-ui-state.ts:22-27`; `src/features/studio/studio-shell-scene-viewport.tsx:222-224`; `src/features/studio/studio-scene-viewport.tsx:130`; `src/features/studio/scene-action-alert.tsx:5-33`.

### AC-STUDIO-SCENE-VALIDATION-ALERTS

Authority: OBSERVED

Manual procedure: In a disposable mission, trigger a scene action whose announcement matches the source validation classifier; repeat the same action while its toast is visible; then trigger a non-matching informational announcement.

Expected: Matching validation/error message appears in the scene toast host; a repeated identical message retriggers it and replaces/closes the previous active validation toast; a non-matching informational message does not create this validation toast. Toast timeout is 6.5 seconds. This records source behavior only; no UI execution is claimed.
