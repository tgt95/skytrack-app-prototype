# Surface reconciliation · 2026-12-26

These are observations of the standalone working tree at 57be6bc with local edits. Use disposable local data and test doubles for storage faults. A mapped assertion may cover only part of a scenario.

## REQ-WORKSPACE-DELETE-CASCADE-ROLLBACK

Authority: OBSERVED

Deleting a non-seed Workspace removes its Project records, Drone profiles, World and map dataset records, AI models, and associated locally stored World/map assets before removing the Workspace registry record. If metadata removal or registry deletion fails, browser storage and deleted assets are restored; failed restoration reports that some data may need checking.

Source: `src/features/library/workspace/delete-workspace.ts:54` · F019

## AC-WORKSPACE-DELETE-CASCADE-ROLLBACK

Authority: OBSERVED

Manual procedure: Create a disposable Workspace with a Project, Drone, World with a stored asset, map dataset with a stored asset, and AI model. Delete it successfully, then separately induce a storage or asset deletion failure and inspect all records and assets.

Expected: Successful deletion removes only the selected Workspace and its resources; failure restores the captured storage and removed assets or reports the restoration failure.

## REQ-WORLD-REFERENCE-RESOLUTION-AND-DELETE-GUARD

Authority: OBSERVED

World deletion references are searched only among missions in the World’s Workspace. A direct Mission worldId takes precedence, then snapshot worldId; the display label is used only when neither stable ID is present. Referenced missions are listed and disable hard-delete confirmation.

Source: `src/features/library/workspace/resource-mission-references.ts:57` · F002

## AC-WORLD-REFERENCE-RESOLUTION-AND-DELETE-GUARD

Authority: OBSERVED

Manual procedure: In one Workspace, create missions referencing a World by direct ID, snapshot-only ID, and legacy label. Add same-named and unrelated missions in a second Workspace, then open the World delete dialog.

Expected: The dialog lists each matching mission from the World’s Workspace only, resolves stable IDs before labels, and blocks hard deletion while any match remains.

## REQ-WORLD-ASSET-DELETE-WARNING

Authority: OBSERVED

After World metadata is successfully removed, failure to clear its stored GLB asset does not restore the World record; the user receives a warning that the World was deleted but its browser file could not be cleared.

Source: `src/features/library/workspace/use-workspace-resources.ts:215` · F002

## AC-WORLD-ASSET-DELETE-WARNING

Authority: OBSERVED

Manual procedure: Delete an unreferenced World while making its GLB asset deletion reject, then inspect the World list, stored asset, and announcement.

Expected: The World record disappears and the UI reports the remaining GLB cleanup failure.

## REQ-AI-MODEL-ACTION-ACCESS-MATRIX

Authority: OBSERVED

SkyTrack-origin models are never manageable; user-upload models are manageable regardless of shared-model permission; Workspace-origin models are manageable only when shared-model editing is enabled and the model has no uploader or is uploaded by the current user. Read-only cards expose no open or menu actions.

Source: `src/features/library/workspace/use-ai-model-access.ts:17` · F003

## AC-AI-MODEL-ACTION-ACCESS-MATRIX

Authority: OBSERVED

Manual procedure: Inspect AI model cards as an Admin and Member with SkyTrack, Workspace-owned by self, Workspace-owned by another user, and user-upload models.

Expected: Edit and Remove actions and card opening appear only for manageable models; read-only cards cannot open the edit dialog.

## REQ-REFERENCED-MODEL-REMOVAL-RETAINS-MISSION-REFERENCE

Authority: OBSERVED

Removing an editable AI model that is referenced by mission workflows remains confirmable after the dialog identifies the referencing Project/Mission records; successful removal deletes the model record while preserving saved Mission workflow model IDs.

Source: `src/features/library/dialogs/library-resource-dialogs-host.tsx:198` · F003

## AC-REFERENCED-MODEL-REMOVAL-RETAINS-MISSION-REFERENCE

Authority: OBSERVED

Manual procedure: Create a mission workflow referencing a removable Workspace model, open Remove, confirm the listed mission, then reopen the mission and inspect its workflow modelId.

Expected: The confirmation identifies the affected mission; after confirmation the model is removed and the saved mission retains the original workflow modelId.

## REQ-WORKSPACE-MEMBER-STORAGE-FAILURE-IS-ATOMIC

Authority: OBSERVED

Member add, role update, and removal require an Admin and persist the complete next member list in the selected Workspace registry key. Protected Owner/current-user entries cannot be removed or reassigned; storage write failure throws an error and leaves the caller’s current member list unchanged.

Source: `src/features/library/workspace/workspace-members.ts:243` · F029

## AC-WORKSPACE-MEMBER-STORAGE-FAILURE-IS-ATOMIC

Authority: OBSERVED

Manual procedure: As Admin, attempt add/update/remove with localStorage writes failing; also try the same mutations as Member and target the Owner/current-user entry.

Expected: Unauthorized and protected-member changes are rejected; storage failure reports a save error with the pre-edit member list still visible; successful allowed changes persist only under that Workspace ID.

## REQ-AI-MODEL-REMOVAL-STORAGE-FAILURE-KEEPS-CONFIRMATION

Authority: OBSERVED

AI model removal is rechecked against current Workspace membership and access permission; if the resource-state save fails, the model remains present and the pending removal ID is not cleared.

Source: `src/features/library/workspace/use-workspace-resources.ts:272` · F003

## AC-AI-MODEL-REMOVAL-STORAGE-FAILURE-KEEPS-CONFIRMATION

Authority: OBSERVED

Manual procedure: Open Remove for a manageable model, force resource persistence to fail, and attempt confirmation; separately change access or Workspace context before invoking removal.

Expected: Failed persistence leaves the model and confirmation pending; stale, cross-Workspace, or unauthorized removal makes no model-list change.

## REQ-PER-DRONE-HOME-WORLD-LINK-SCOPE

Authority: OBSERVED

Implementation evidence: Each mission drone may have an individual Home. Editing the primary Home mirrors it to mission spawn and clears worldHome; editing a secondary Home leaves the World Home link intact. The approved policy, including independent fallback to Mission Home, is `REQ-DRONE-HOME-POLICY`.

Source: `src/domain/mission-fleet.ts:178` · F058

## AC-PER-DRONE-HOME-WORLD-LINK-SCOPE

Authority: OBSERVED

Manual procedure: Create a two-drone mission linked to a World, set distinct Homes, move the secondary Home, then move the primary Home. Save and round-trip the Code JSON.

Expected: Each drone retains its own Home; the secondary edit preserves worldHome, while the primary edit updates mission spawn and clears worldHome. The linked World revision remains unchanged. This observed case does not establish compliance with all approved default and identity rules.

## REQ-REMOVE-DRONE-CLEARS-BLOCK-ASSIGNMENTS

Authority: OBSERVED

An attempt to remove the last fleet member or an unknown member leaves the mission unchanged. Removing an existing member from a larger fleet keeps its blocks but clears their assignments.

Source: `src/domain/mission-fleet.ts:85` · F008

## AC-REMOVE-DRONE-CLEARS-BLOCK-ASSIGNMENTS

Authority: OBSERVED

Manual procedure: In a disposable two-drone mission, assign a Route and Area to the secondary drone and remove it. Then try to remove the only remaining drone and an unknown drone ID.

Expected: The secondary member is removed, its Route and Area remain present but become unassigned, and the remaining drone is primary. Attempts to remove the last or unknown member leave the mission unchanged.

## REQ-PROMOTE-FLEET-MEMBER-TO-PRIMARY

Authority: OBSERVED

Promoting a secondary member mirrors its profile into the legacy vehicle and droneId fields without changing block assignment IDs. Selecting the current primary or an unknown member does nothing.

Source: `src/domain/mission-fleet.ts:75` · F008

## AC-PROMOTE-FLEET-MEMBER-TO-PRIMARY

Authority: OBSERVED

Manual procedure: Assign blocks across two mission drones, promote the secondary member, then inspect the ordered fleet, legacy mission fields and assignments.

Expected: The promoted drone is first and supplies vehicle and droneId; the other member and all Route/Area assignment IDs remain unchanged.

## REQ-INVALID-BLOCK-ASSIGNMENT-BECOMES-UNASSIGNED

Authority: OBSERVED

Assigning a Route or Area to an ID not present in the normalized mission fleet stores a null assignment; an unknown block ID leaves the mission unchanged.

Source: `src/domain/mission-fleet.ts:104` · F008

## AC-INVALID-BLOCK-ASSIGNMENT-BECOMES-UNASSIGNED

Authority: OBSERVED

Manual procedure: Call the Route and Area assignment actions with an unknown drone ID, then repeat using a nonexistent block ID and compare mission data.

Expected: Existing blocks become unassigned for the invalid drone ID. A nonexistent Route or Area produces no mission change.

## REQ-DRONE-LAND-FALLBACK-CHAIN

Authority: OBSERVED

A drone's effective Land point resolves in order from its explicit Land, to its individual Home, to mission spawn; clearing explicit Land removes its point and elevation override so fallback applies again.

Source: `src/domain/mission-fleet.ts:221` · F057

## AC-DRONE-LAND-FALLBACK-CHAIN

Authority: OBSERVED

Manual procedure: Give one drone an individual Home and explicit Land, inspect its effective Land, clear Land and inspect again. Repeat with no individual Home.

Expected: Explicit Land wins while set; clearing it returns to that drone's Home, or mission spawn when no individual Home exists. Land elevation override is cleared with the explicit point.

## REQ-MISSION-SEQUENCE-SKIPS-INVALID-AND-DUPLICATE-ITEMS

Authority: OBSERVED

A stored Route/Area sequence keeps only valid first occurrences and appends omitted valid blocks in fallback order; an empty or absent sequence uses Route-first then Area fallback order.

Source: `src/domain/mission-sequence.ts:288` · F032

## AC-MISSION-SEQUENCE-SKIPS-INVALID-AND-DUPLICATE-ITEMS

Authority: OBSERVED

Manual procedure: Load a mission with a sequence containing duplicate, deleted and invalid block references plus one omitted valid Area, then load a mission with no sequenceOrder.

Expected: Each current Route or Area occurs once. Invalid references disappear, omitted blocks append in fallback order, and legacy missions receive Route-first then Area order.

## REQ-SENSOR-PREVIEW-MULTIDRONE-PLAN-BINDING

Authority: OBSERVED

With multiple drone plans, each sensor preview view offers drone/feed pairs, validates the selected pair, and renders the selected drone's plan with that view's feed; malformed or stale pairs leave the current view unchanged.

Source: `src/features/scene/sensor-preview.tsx:257` · F007

## AC-SENSOR-PREVIEW-MULTIDRONE-PLAN-BINDING

Authority: OBSERVED

Manual procedure: Open Simulation with a multi-drone plan, change the drone and feed for an added sensor view, and inspect a stale or invalid selection path.

Expected: The selector identifies drone and feed together, the rendered view receives the selected drone plan, and invalid selections do not change the view.

## REQ-INSIGHTS-REPLAY-SPEED-AND-END-STATE

Authority: OBSERVED

Mission Insights replay advances by elapsed time multiplied by selected playback speed, publishes position updates at a bounded cadence, and stops at the timeline duration.

Source: `src/features/mission-insights/mission-insights-flight-replay.tsx:198` · F061

## AC-INSIGHTS-REPLAY-SPEED-AND-END-STATE

Authority: OBSERVED

Manual procedure: Open a report replay, play at different speeds, then let playback reach the timeline end.

Expected: Replay advances according to speed and turns off at the final timeline position.

## REQ-INSIGHTS-REPLAY-MISSING-STATE-FEEDBACK

Authority: OBSERVED

When replay position or attitude data is unavailable for the selected replay time, Mission Insights replaces the replay readout with an explicit unavailable state.

Source: `src/features/mission-insights/mission-insights-flight-replay.tsx:241` · F061

## AC-INSIGHTS-REPLAY-MISSING-STATE-FEEDBACK

Authority: OBSERVED

Manual procedure: Inspect the replay's unavailable-data rendering branch for a time where position or attitude cannot be resolved.

Expected: The replay shows “Replay data is unavailable.” instead of rendering incomplete telemetry.

## REQ-INSIGHTS-PLANNER-EVENT-SEARCH-FILTER-AND-SEEK

Authority: OBSERVED

Planner events can be searched across formatted time, level, segment, tag, and message, then filtered by tag, action-status interval, and artifact availability; clicking a result selects it and seeks replay to its timestamp.

Source: `src/features/mission-insights/mission-insights-planner-events.tsx:251` · F062

## AC-INSIGHTS-PLANNER-EVENT-SEARCH-FILTER-AND-SEEK

Authority: OBSERVED

Manual procedure: Search for event text, combine a tag/status/artifact filter, click a remaining event, and inspect the replay time and no-match state.

Expected: Filters intersect and update the count; selecting a result highlights it and seeks replay to its time; no results show a search/filter empty state.

## REQ-INSIGHTS-EVENT-ARTIFACT-DRAWER

Authority: OBSERVED

A planner event with available artifacts exposes an artifact-count action that opens a drawer containing the artifacts linked to that event; the drawer can route to the report's media files.

Source: `src/features/mission-insights/mission-insights-planner-events.tsx:403` · F062

## AC-INSIGHTS-EVENT-ARTIFACT-DRAWER

Authority: OBSERVED

Manual procedure: Open a report with artifact-linked events, select an event's artifact action, then use the drawer's media-files action.

Expected: Only artifacts referenced by the selected event appear in the drawer, and the media-files action opens the report's file browser.

## REQ-INSIGHTS-MEDIA-FILE-SEARCH-AND-INSPECTION

Authority: OBSERVED

Mission Insights presents report files in an expandable folder tree or a case-insensitive filename-filtered list; selecting a file shows supported JSON or code content plus artifact metadata, while unsupported types retain metadata without a content preview.

Source: `src/features/mission-insights/mission-insights-report-media-files.tsx:189` · F063

## AC-INSIGHTS-MEDIA-FILE-SEARCH-AND-INSPECTION

Authority: OBSERVED

Manual procedure: Open report media files, expand and collapse folders, search for a filename, and inspect JSON, code, and unsupported file types.

Expected: Search returns matching file names or a no-match state; supported selected files show content and metadata, while unsupported files show details without a content preview.

## DEC-INSIGHTS-IMAGE-DETECTION-EVIDENCE

Authority: APPROVED

Decision record: [DR-055](../../../../decisions/DR-055-mission-insights-image-detection-evidence.md). Scope: one class/confidence row per resolved object in selected image Evidence.

## REQ-INSIGHTS-IMAGE-DETECTION-EVIDENCE

Authority: APPROVED

Owner source: T-795 request, 2026-12-29. Scope: per-object details for a selected image in Mission Insights. Decision record: [DR-055](../../../../decisions/DR-055-mission-insights-image-detection-evidence.md).

For a selected image with available object detections, the Evidence panel shows one row per detected object with class and confidence to two decimal places. Displayed class uses the same uppercase casing as the image preview label. Rows use the same resolved detection data as the image preview and preserve the actual linked-artifact or supported recording-frame source. Missing detections must not be fabricated, and recording-frame annotations must not be presented as a separate still-image invocation.

Source: `src/features/mission-insights/mission-insights-report-media-metadata.tsx` · F063

## AC-INSIGHTS-IMAGE-DETECTION-EVIDENCE

Authority: APPROVED

Manual procedure: Open `capture-007.jpg`, `capture-001.jpg`, and the AI snapshot in the target Leeville Mission Insights report. Compare the Evidence Detections table with each preview label and count. Inspect a zero-detection image and a non-target run sharing the mission ID.

Expected: Each detected image shows one Class/Confidence row per preview detection with matching uppercase class and confidence rounded to two decimals. Capture007 shows BUILDING 0.92 and 0.94; capture001 shows BUILDING 0.91, 0.94 and 0.83; the AI snapshot shows BUILDING 0.94, 0.86 and 0.90. A zero-detection image has no fabricated rows, and the non-target run receives no Leeville sidecar detections.

## DEC-INSIGHTS-VIDEO-AREA-COUNT

Authority: APPROVED

Decision record: [DR-056](../../../../decisions/DR-056-mission-insights-video-area-count.md). Owner evidence (2026-12-29): “Ẩn số Area đến khi có mapping detection-to-Area”. No reason was supplied.

## REQ-INSIGHTS-VIDEO-AREA-SUMMARY

Authority: APPROVED

For Mission Insights video summaries, preserve the existing detection-event count. Omit the Areas count when detections have no explicit Area mapping. Planned `field.areas` and object-track count are not substitutes.

Source: `src/features/mission-insights/mission-insights-report-media-metadata.tsx` · F063

## AC-INSIGHTS-VIDEO-AREA-SUMMARY

Authority: APPROVED

Manual procedure: Open the target Leeville recording in Mission Insights and inspect its video summary while sidecar detections have no `area_id` mappings.

Expected: The existing detection-event count remains visible and no Areas count is shown. Do not derive an Areas count from planned `field.areas` or object-track count.

## REQ-INSIGHTS-DOWNLOAD-JSON-PAYLOAD

Authority: OBSERVED

Download report produces formatted JSON containing the selected run, report sample, and replay timeline, with a filename based on the run ID or sample key.

Source: `src/features/mission-insights/mission-insights-page-toolbar.tsx:7` · F064

## AC-INSIGHTS-DOWNLOAD-JSON-PAYLOAD

Authority: OBSERVED

Manual procedure: Open Insights for a run and a sample and invoke Download report; inspect filename and top-level JSON fields.

Expected: A mission-insights-<run-id-or-sample-key>.json file contains selectedRun, sample, and replay fields.

## TEST-WORKSPACE-REMOVAL

Authority: OBSERVED

Test title: `workspace removal filters scoped records and deletes linked assets before registry removal`

Filters project, profile and resource lists and deletes both synthetic assets.

## TEST-FAILED-WORKSPACE

Authority: OBSERVED

Test title: `failed workspace persistence restores local records and both asset types`

Restores the original project store and two asset types after rejected persistence.

## TEST-WORKSPACE-RECOVERY

Authority: OBSERVED

Test title: `workspace recovery failure reports incomplete restoration`

Propagates an explicit recovery error when asset restoration fails.

## TEST-SEQUENCE-LOOKUP

Authority: OBSERVED

Test title: `sequence lookup ignores duplicates and unknown ids, then appends missing blocks`

Checks first occurrences and recovery of omitted blocks.

## TEST-MISSION-INSIGHTS-OMITS

Authority: OBSERVED

Test title: `Mission Insights omits boilerplate sample disclaimers and exports report data`

Checks the toolbar export call and selectedRun field in source only.

## TEST-BLOCKED-DRONE

Authority: OBSERVED

Test title: `blocked Drone and World deletes make no persistence or close calls`

Checks the blocked delete path makes no persistence or close calls.

## REQ-WORLD-CARD-ACTIONS

Authority: OBSERVED

On My Worlds, running jobs allow progress and cancellation. Failed jobs also allow retry. Ready Worlds offer Sync before synchronization and Share after synchronization until shared. Shared-tab cards allow Open or View progress and Export, with no enabled mutation actions.

Source: `src/features/library/worlds/world-card-actions.ts:35` · F002. Status and tab inputs come from `worlds-route-page.tsx:211`.

## AC-WORLD-CARD-ACTIONS

Authority: OBSERVED

Manual procedure: Inspect a ready, running and failed card on My Worlds and Shared. Compare synced and unsynced ready cards without invoking sync or cancel.

Expected: Only failed personal jobs allow Retry. Shared cards never allow deletion or cancellation. Sync and Share are mutually exclusive.

## TEST-WORLD-CARD-ACTIONS

Authority: OBSERVED

Test title: `World action availability follows sharing, reconstruction and sync state`

Assertion scope: World action availability follows sharing, reconstruction and sync state. Pure function check only.

## TEST-WORLD-REFERENCE-RESOLUTION-AND-DELETE-GUARD

Authority: OBSERVED

Test title: `World references prefer direct IDs then snapshot IDs before legacy names within one Workspace`

Assertion scope: World references prefer direct IDs then snapshot IDs before legacy names within one Workspace. Pure function check only.

## TEST-AI-MODEL-ACTION-ACCESS-MATRIX

Authority: OBSERVED

Test title: `model management distinguishes catalog origin, shared permission and uploader`

Assertion scope: model management distinguishes catalog origin, shared permission and uploader. Pure function check only.

## TEST-DRONE-LAND-FALLBACK-CHAIN

Authority: OBSERVED

Test title: `Land resolution prefers explicit point then individual Home then mission spawn`

Assertion scope: Land resolution prefers explicit point then individual Home then mission spawn. Pure function check only.
