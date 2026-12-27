# Observed planning behavior

Static inspection, 2026-12-26, working tree based on 57be6bc with local edits. Use disposable records for the checks below. These scenarios have no runtime verdict.

## REQ-ADDRESS-SEARCH

Authority: OBSERVED

Address search suggestions start for queries of at least three characters; choosing a result or submitting a search moves the 2D Mission origin and existing geometry together, records attribution, and shows no-result or request-error status. Search is closed and pending requests are aborted when leaving the 2D Studio context or changing Mission.

Source: `src/features/search/use-address-search.ts:185` · F031

## AC-ADDRESS-SEARCH

Authority: OBSERVED

Manual procedure: Inspect suggestion threshold, result selection, no-result/error handling, and route/world cleanup conditions in the address-search flow.

Expected: A selected match updates Mission origin and moves existing geometry, while unavailable or empty results leave the Mission unchanged and report status; search does not remain open for a different Mission or non-2D world.

## REQ-ROUTE-NORMALIZE

Authority: OBSERVED

Authored waypoints are normalized onto an existing or default Route; routes without authored geometry are removed from the active sequence, and stored Route/Area ordering drops invalid or duplicate references before appending missing blocks in stable Route-then-Area fallback order.

Source: `src/domain/mission-sequence.ts:163` · F032

## AC-ROUTE-NORMALIZE

Authority: OBSERVED

Manual procedure: Inspect the normalization result for explicit stored Route/Area order containing valid, missing, duplicate, and removed block references; then load a legacy snapshot with no `sequenceOrder`. Do not use this case as evidence of a reachable block-reorder UI action.

Expected: The normalized sequence retains each valid stored block once in the stored order; missing/duplicate references and deleted or empty Route references are removed; legacy snapshots use Route-first then Area order. The current sequence UI source has no block-level reorder callback; reachable block reorder remains an implementation discrepancy tracked in `coverage.md`.

## REQ-WAYPOINT-ADD

Authority: OBSERVED

Adding a waypoint selects the requested Route or the first/default Route, rounds coordinates to tenths of a metre, uses the mission take-off altitude, applies Route reconnaissance actions when enabled, commits the waypoint, and selects it.

Source: `src/features/studio/use-mission-waypoint-commands.ts:37` · F033

## AC-WAYPOINT-ADD

Authority: OBSERVED

Manual procedure: Add a waypoint to a Route with reconnaissance off, then add the first waypoint to a reconnaissance-enabled Route.

Expected: Each new point belongs to the selected Route at take-off altitude; the reconnaissance Route's first point gets its configured capture setup; the created waypoint becomes selected.

## REQ-WAYPOINT-REORDER

Authority: OBSERVED

Reordering preserves waypoint identity, coordinates, actions and Area/Avoid provenance, clamps the destination index, and renumbers the resulting sequence; missing IDs and no-op moves leave the list unchanged.

Source: `src/domain/mission-sequence.ts:146` · F034

## AC-WAYPOINT-REORDER

Authority: OBSERVED

Manual procedure: Move an authored waypoint to a different sequence index, then attempt a move to an out-of-range index and a missing ID.

Expected: A valid move changes order and sequence numbers while retaining waypoint data; out-of-range destinations clamp to an end; missing-ID and same-position moves do not alter the list.

## REQ-DOCUMENT-HISTORY

Authority: OBSERVED

Each changed committed edit adds one pre-edit snapshot and clears redo history; undo and redo restore snapshots; loading resets both history stacks and establishes the restored mission as the saved baseline; saving updates the baseline without clearing history.

Source: `src/features/studio/mission-document.ts:65` · F035

## AC-DOCUMENT-HISTORY

Authority: OBSERVED

Manual procedure: Commit two edits, undo and redo, load a saved mission, then edit and save it.

Expected: Undo/redo traverse committed states, loading starts clean with empty history, and saving clears the dirty state while prior committed edits remain undoable.

## REQ-AREA-GENERATE

Authority: OBSERVED

Area regeneration recalculates scan lanes and capture waypoints, reuses prior IDs and per-waypoint altitude overrides/actions when points still match, orders generated points with their Route/Area blocks, and renumbers the combined authored/generated route.

Source: `src/domain/mission-generation.ts:96` · F036

## AC-AREA-GENERATE

Authority: OBSERVED

Manual procedure: Create an Area scan, customize a generated point's altitude and camera action, adjust Area scan settings, and regenerate.

Expected: Generated lanes and points reflect current Area geometry/settings; matching points retain IDs and custom overrides/actions; authored Route points remain and combined order follows the sequence blocks.

## REQ-AVOID-GENERATE

Authority: OBSERVED

Generated Avoid detours are stripped and recomputed from the current authored plus Area-generated route after Area regeneration, reusing prior detour identifiers by Avoid zone.

Source: `src/domain/mission-generation.ts:175` · F037

## AC-AVOID-GENERATE

Authority: OBSERVED

Manual procedure: Draw a Route through an Avoid zone, then change the Route or Avoid geometry and commit the edit.

Expected: The effective path is recomputed around the current Avoid geometry; obsolete generated detours are removed and stable matching detour IDs are reused.

## REQ-AREA-ACTIONS

Authority: OBSERVED

Waypoint actions are included in generated Area point retention; photo actions are added or removed according to capture-point status and enabled 2D reconnaissance, while a default gimbal setup is created at the first capture waypoint when absent.

Source: `src/domain/mission-generation.ts:131` · F038

## AC-AREA-ACTIONS

Authority: OBSERVED

Manual procedure: Generate a 2D reconnaissance Area, edit a generated capture point's action list, then regenerate with capture settings changed.

Expected: Photo actions match generated capture points, retained non-photo actions stay attached to matching points, and the first capture point has the configured gimbal setup.

## REQ-MISSION-VALIDATION

Authority: OBSERVED

Validation reports empty or one-point route errors, invalid Area polygon or no-scan-lane errors targeted to the Area, zone-rule issues, a no-camera/LiDAR warning for a route with at least two points, and drone-assignment issues; Simulation is gated only by errors.

Source: `src/domain/mission-validation.ts:21` · F039

## AC-MISSION-VALIDATION

Authority: OBSERVED

Manual procedure: Inspect an empty mission, a one-point mission, a self-crossing Area, a valid two-point route without actions, and a mission with an invalid drone assignment.

Expected: Each invalid condition produces a specific issue, Area issues identify the Area, action absence is a warning, and Simulation is disabled when an error exists but not by a warning alone.

## REQ-CODE-EXPORT

Authority: OBSERVED

Mission JSON export normalizes routes and serializes mission metadata, drone fleet, explicit Route/Area ordering, workflows, waypoint coordinates/actions/provenance, Areas and Avoid zones into formatted JSON.

Source: `src/domain/mission-serialization.ts:72` · F040

## AC-CODE-EXPORT

Authority: OBSERVED

Manual procedure: Open Code in JSON mode for a mission containing a Route, Area-generated points, actions, workflow, and Exclusion zone.

Expected: The editor contains formatted mission JSON with normalized block ordering and the represented mission geometry, actions, assignments, workflows and zone placement fields.

## REQ-CODE-APPLY

Authority: OBSERVED

Applying JSON rejects malformed JSON, non-object values, missing waypoint arrays, and unsupported or invalid surface placement extensions with an error and no mission commit; valid JSON replaces the visual mission and recomputes generated geometry for 2D missions.

Source: `src/features/studio/use-studio-actions.ts:112` · F041

## AC-CODE-APPLY

Authority: OBSERVED

Manual procedure: Apply invalid JSON, an object without waypoints, a valid edited mission JSON, and a valid 2D mission JSON with changed Area settings.

Expected: Invalid drafts show an error and leave the visual mission unchanged; valid JSON updates the visual mission; 2D Area and Avoid-derived geometry is recomputed.

## REQ-ZONE-VALIDATION

Authority: OBSERVED

Zone validation rejects non-closed or crossing rings with a targeted zone error and routes valid Exclusion placement through readiness and zone-rule checks.

Source: `src/domain/mission-zone-validation.ts:83` · F042

## AC-ZONE-VALIDATION

Authority: OBSERVED

Manual procedure: Inspect a malformed Exclusion polygon, an unready placed Exclusion, and a ready placed Exclusion intersecting a Route or take-off point.

Expected: Malformed or unready geometry produces a targeted validation issue; valid placement is checked against mission paths and take-off constraints before Simulation can proceed.

## REQ-DOCUMENT-SAVE

Authority: OBSERVED

Committed edits preserve undo history across saves. Identical commits do not push another snapshot.

Source: `src/features/studio/mission-document.ts:74` · F035

## AC-DOCUMENT-SAVE

Authority: OBSERVED

Manual procedure: Rename a disposable mission, repeat the same name, undo, redo and save. Undo once more.

Expected: One undo restores the original name. Redo restores the edit. Save clears dirty state without losing history.

## REQ-DOCUMENT-PREVIEW

Authority: OBSERVED

A panel preview commits against the state before preview.

Source: `src/features/studio/mission-document.ts:75` · F035

## AC-DOCUMENT-PREVIEW

Authority: OBSERVED

Manual procedure: Preview two values in a mission panel, commit the second, then undo once.

Expected: The original value returns without an intermediate preview step.

## REQ-INCLUSION-MEMBERSHIP

Authority: OBSERVED

Inclusion membership is determined independently by each preflight Home, including the footprint boundary.

Source: `src/domain/mission-zone-validation.ts:306` · F056

## AC-INCLUSION-MEMBERSHIP

Authority: OBSERVED

Manual procedure: Give two drones Homes inside and outside one Inclusion. Route each across the boundary. Repeat with the first Home on the edge.

Expected: Only the inside or boundary member gets a violation for leaving. Entry does not bind the outside drone.

## REQ-LANDING-RESOLVE

Authority: OBSERVED

A blocked return anchor triggers a search outside No landing zones constrained by Inclusion membership at Home. Invalid No landing rings prevent resolution.

Source: `src/domain/mission-landing.ts:16` · F057

## AC-LANDING-RESOLVE

Authority: OBSERVED

Manual procedure: Place Land in a No landing zone inside an Inclusion containing Home. Inspect the resolved point, then invalidate the No landing ring.

Expected: The replacement stays in the Inclusion and outside the forbidden footprint if feasible. An invalid ring yields no point.
