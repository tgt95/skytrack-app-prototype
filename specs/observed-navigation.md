# Observed navigation behavior

Static inspection, 2026-12-26, working tree based on 57be6bc with local edits. Use disposable records for the checks below. These scenarios have no runtime verdict.

## REQ-REPORT-NAVIGATION

Authority: OBSERVED

Mission Insights exposes report tabs in URL state; tab navigation adds browser history entries and back/forward restores the selected tab. Copy URL reports clipboard success or failure.

Source: `src/features/mission-insights/mission-insights-page.tsx:88` · F045

## AC-REPORT-NAVIGATION

Authority: OBSERVED

Manual procedure: Open a Mission Insights report, switch tabs, use browser Back/Forward and copy the report URL with clipboard available and unavailable.

Expected: Each tab selection appears in the URL and history navigation restores it. Copy shows a success toast or an actionable error.

## REQ-STUDIO-STAGE

Authority: OBSERVED

The shell routes Design and Simulation stages through a shared scene viewport and stage-specific inspector; design drawing tools are suppressed outside Design and simulation camera/control state is passed to the scene.

Source: `src/features/studio/studio-shell-scene-viewport.tsx:95` · F047

## AC-STUDIO-STAGE

Authority: OBSERVED

Manual procedure: Switch between Design and Simulation, select a drawing tool, and inspect the map viewport and right inspector in each stage.

Expected: Design exposes drawing interactions. Simulation uses the shared viewport with selection tool and simulation state; the inspector switches to simulation controls.

## REQ-VIEW-PARSE

Authority: OBSERVED

A non-plan tab takes precedence over stage and panel. Simulation suppresses the design panel selection.

Source: `src/features/studio/mission-view-url.ts:24` · F050

## AC-VIEW-PARSE

Authority: OBSERVED

Manual procedure: Parse ?tab=report&stage=simulation&view=code then ?stage=simulation&view=code in parseMissionViewSearch.

Expected: The first result is report/design/design and the second is plan/simulation/design.

## REQ-VIEW-QUERY

Authority: OBSERVED

View serialization preserves unrelated parameters and removes stale tab, stage and view selections.

Source: `src/features/studio/mission-view-url.ts:40` · F051

## AC-VIEW-QUERY

Authority: OBSERVED

Manual procedure: Serialize plan/design/preview against ?tab=fly&stage=simulation&ref=1.

Expected: Only ref=1 and view=preview remain.

## REQ-KEYBOARD-CANCEL

Authority: OBSERVED

Escape outside text entry cancels the edit drag before settings, pending geometry or selection.

Source: `src/features/studio/use-mission-keyboard.ts:165` · F052

## AC-KEYBOARD-CANCEL

Authority: OBSERVED

Manual procedure: Start an edit drag on a selected point and press Escape. Repeat while typing in an input.

Expected: The drag cancels first. Typing does not dispatch the mission Escape action.

## REQ-KEYBOARD-PLAY

Authority: OBSERVED

With a simulation plan, Space starts, aborts or restarts playback and P toggles running and paused.

Source: `src/features/studio/use-mission-keyboard.ts:275` · F053

## AC-KEYBOARD-PLAY

Authority: OBSERVED

Manual procedure: With an idle plan press Space, P, P, Space and Space again outside inputs.

Expected: Playback starts, pauses, resumes, aborts and restarts with design retained.

## REQ-REPORT-PATH

Authority: OBSERVED

The sanitized report path removes the run prefix and reduces other absolute paths to basenames.

Source: `src/features/mission-insights/mission-insights-report-media-path.ts:13` · F054

## AC-REPORT-PATH

Authority: OBSERVED

Manual procedure: Pass synthetic availability locations /runs/demo/images/a.jpg and /tmp/a.jpg to sanitizedReportPath.

Expected: The respective labels are images/a.jpg and a.jpg.

## REQ-REPORT-CAPTURE

Authority: OBSERVED

Replay capture events exclude offsets outside the recording interval.

Source: `src/features/mission-insights/mission-insights-report-media-playback.ts:42` · F055

## AC-REPORT-CAPTURE

Authority: OBSERVED

Manual procedure: Supply captures before, at both endpoints and after a known recording interval to buildCaptureEvents.

Expected: Both boundary captures remain. Earlier and later captures are excluded.
