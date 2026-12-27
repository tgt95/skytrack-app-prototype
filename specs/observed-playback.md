# Observed playback behavior

Static inspection, 2026-12-26, working tree based on 57be6bc with local edits. Use disposable records for the checks below. These scenarios have no runtime verdict.

## REQ-SIMULATION-RUN

Authority: OBSERVED

Simulation is locked when no plan exists and displays the plan gate reason; a plan exposes run, pause, resume, abort and restart actions with per-drone telemetry and event state.

Source: `src/features/simulation/simulation-panel.tsx:170` · F009

## AC-SIMULATION-RUN

Authority: OBSERVED

Manual procedure: Open Simulation for a mission without a valid plan, then for a valid mission run, pause, resume, abort and restart.

Expected: The invalid plan shows a locked state and reason. A valid plan changes run status and telemetry through the selected lifecycle actions.

## REQ-WIND-SETTINGS

Authority: OBSERVED

Opening wind settings seeds a transient preview from the mission; closing the subpage clears that preview, while mission edits are routed through the mission update callback.

Source: `src/features/simulation/simulation-panel.tsx:143` · F044

## AC-WIND-SETTINGS

Authority: OBSERVED

Manual procedure: Open Wind settings from Simulation, inspect the preview, edit a wind setting, then close and reopen the subpage without saving the mission.

Expected: The settings page receives the mission wind state and updates; closing clears the transient preview. Persisted mission changes occur only through the mission update action.

## REQ-PREVIEW-CONTROLS

Authority: OBSERVED

Flight Preview can play or pause, scrub its shared timeline and select playback speed. A blocked transfer produces no preview poses; valid fleet plans derive each drone pose from that plan at the current preview time.

Source: `src/features/simulation/mission-preview.tsx:58` · F011

## AC-PREVIEW-CONTROLS

Authority: OBSERVED

Manual procedure: Open Preview for a valid multi-drone mission, play, pause, scrub and change speed; repeat with a blocked-transfer mission.

Expected: Each assigned drone follows its own route on the shared timeline and stops at duration. Blocked transfer shows no partial drone poses.

## REQ-WIND-DISPLAY

Authority: OBSERVED

The scene can show a wind particle overlay when enabled; the overlay uses mission or transient preview settings and does not draw when wind is disabled, hidden or at zero speed.

Source: `src/features/simulation/wind-particle-overlay.tsx:138` · F046

## AC-WIND-DISPLAY

Authority: OBSERVED

Manual procedure: Enable wind visualization in the scene, compare enabled wind with wind disabled and zero speed, then change camera orientation while the preview is open.

Expected: Particles render for active nonzero wind and disappear when disabled, hidden or zero speed. Static/reduced-motion projection redraws on camera changes and releases its camera subscription on cleanup.

## REQ-DRONE-HOME

Authority: OBSERVED

Implementation evidence: An explicit individual Home overrides mission spawn; moving a secondary Home preserves the World link. The approved rule, including the default when no individual Home is set, is `REQ-DRONE-HOME-POLICY`.

Source: `src/domain/mission-fleet.ts:178` · F058

## AC-DRONE-HOME

Authority: OBSERVED

Manual procedure: Set distinct Homes for two linked mission drones, change the secondary Home and round-trip through Code.

Expected: The secondary point survives independently and its edit leaves the World link intact. This checks only the observed secondary-edit branch; it does not establish default fallback or full policy compliance.

## REQ-WIND-DIRECTION

Authority: OBSERVED

Meteorological FROM and ENU push TO angles convert in either direction by normalizing 270 minus the input to [0, 360).

Source: `src/domain/wind-direction.ts:6` · F059

## AC-WIND-DIRECTION

Authority: OBSERVED

Manual procedure: Convert ENU angles 0, 90, 270 and 360 to FROM and back.

Expected: FROM angles are 270, 180, 0 and 270 degrees. Reverse conversion returns the normalized original.
