# Library navigation and account surfaces

Authority: OBSERVED. This record captures source-visible behavior only. It does not approve product scope or establish runtime outcomes.

## ENT-TEMPLATE
Authority: OBSERVED
Template: Template records surfaced by Home and Templates. Source: `src/features/library/pages/templates-page.tsx`.

## ENT-FLIGHT-MONITOR
Authority: OBSERVED
Flight monitoring surface: The Studio Fly stage; the current route shows an in-development placeholder. Source: `src/features/studio/studio-map-overlays.tsx`.

## ENT-ACCOUNT
Authority: OBSERVED
Account preferences: Profile and browser-persisted user preference state. Source: `src/features/library/account/preferences-settings-page.tsx`.

## ENT-LIBRARY-SECTION
Authority: OBSERVED
Library section: A route-level Library page such as Logs or Docs. Source: `src/features/library/library-main-content.tsx`.

## ENT-DOWNLOAD-TARGET
Authority: OBSERVED
Download target: A platform option with enabled or disabled configuration. Source: `src/features/library/pages/download-platform-options.tsx`.

## REQ-HOME-SUMMARY
Authority: OBSERVED
Home exposes New mission, at most five recent Mission cards, and template View all when templates are available.
Source: `src/features/library/pages/home-page.tsx`.

## AC-HOME-SUMMARY
Authority: OBSERVED
Manual procedure: Open Home with more than five Missions and at least one template. Confirm New mission enters creation, no more than five recent cards render, and View all opens Templates.
Expected: New mission enters creation, at most five recent cards render, and View all opens Templates.

## REQ-RECENT-FILTER
Authority: OBSERVED
Recent Missions can be filtered by Workspace and shared user together; Clear filters resets both selections after a no-match result.
Source: `src/features/library/pages/recent-page.tsx`.

## AC-RECENT-FILTER
Authority: OBSERVED
Manual procedure: Open Recent, select a Workspace and user, inspect the intersection, create a no-match state, then use Clear filters.
Expected: Results reflect both selected filters; Clear filters clears both and restores the unfiltered state.

## REQ-TEMPLATE-FLOW
Authority: OBSERVED
Template discovery supports search, detail preview, and Use template handoff into Mission creation with the selected template.
Source: `src/features/library/pages/templates-page.tsx`.

## AC-TEMPLATE-FLOW
Authority: OBSERVED
Manual procedure: Search Templates, open a result, inspect its detail, then use it and inspect the Mission creation handoff.
Expected: Search narrows results, detail identifies the selected template, and Use template enters creation with that selection.

## REQ-FLY-PLACEHOLDER
Authority: OBSERVED
Selecting Fly displays a static flight-monitoring in-development state; live monitoring controls are not implemented in the inspected source.
Source: `src/features/studio/studio-map-overlays.tsx`.

## AC-FLY-PLACEHOLDER
Authority: OBSERVED
Manual procedure: Open a Mission and select Fly. Inspect the rendered state and available controls.
Expected: The page displays the in-development flight-monitoring state and has no live telemetry controls.

## REQ-STUDIO-REPORT-LIST
Authority: OBSERVED
Studio Report lists local sample runs, supports run-name search, and opens an eligible selected run in Mission Insights with URL/history back navigation.
Source: `src/features/studio/report-table.tsx`.

## AC-STUDIO-REPORT-LIST
Authority: OBSERVED
Manual procedure: Select Report, search by run name, open an eligible run, change an Insights tab, then navigate back.
Expected: Search filters local report rows; selecting a row opens the selected run in Insights; history returns to Report. Data provenance beyond the module-local array is not established.

## REQ-ACCOUNT-PREFERENCES
Authority: OBSERVED
Account settings expose profile and preferences; preference values include mission design, notifications, theme, and email notifications, with reset defaults and save-failure feedback.
Source: `src/features/library/account/preferences-settings-page.tsx`.

## AC-ACCOUNT-PREFERENCES
Authority: OBSERVED
Manual procedure: Open Settings → Preferences, inspect each setting, change and reload values, invoke Reset defaults, and inspect the storage failure branch.
Expected: Preferences persist through the configured browser storage or show a save error; Reset defaults restores the configured defaults.

## REQ-LOGS
Authority: OBSERVED
Library Logs renders the dedicated Log analysis page and LogAnalysisPageContent.
Source: `src/features/library/library-main-content.tsx`.

## AC-LOGS
Authority: OBSERVED
Manual procedure: Navigate to Logs from Library and inspect its heading and rendered log analysis content.
Expected: Logs shows the Log analysis heading and renders LogAnalysisPageContent.

## REQ-DOWNLOAD-AVAILABILITY
Authority: OBSERVED
Download page exposes configurable platform targets; disabled targets remain unavailable and source alone does not establish downloadable artifact availability.
Source: `src/features/library/pages/download-platform-options.tsx`.

## AC-DOWNLOAD-AVAILABILITY
Authority: OBSERVED
Manual procedure: Open Download, inspect each platform and target state, and activate enabled targets; check that disabled targets cannot activate.
Expected: Target actions follow their configured enabled state; disabled targets remain unavailable. Artifact availability is not inferred from this UI branch.

## REQ-DOCS-EMPTY
Authority: OBSERVED
The Docs and Documentation routes resolve to a Library Docs section that currently renders the generic “No docs available” state with Back to Home. Source: `src/features/library/router.ts` and `src/features/library/library-main-content.tsx`.

## AC-DOCS-EMPTY
Authority: OBSERVED
Manual procedure: Navigate to `/docs` and `/documentation`, inspect the rendered empty state, and activate Back to Home.
Expected: Both route aliases render the generic Docs empty state and Back to Home returns to Home. This records current source behavior and does not determine whether documentation is in product scope.

## REQ-SHARED-READONLY
Authority: OBSERVED
Shared with me lists shared project fixtures with owner, Workspace, mission count and shared time; opening a project shows its missions with view-only labels and no mutation actions. Source: `src/features/library/pages/shared-pages.tsx`.

## AC-SHARED-READONLY
Authority: OBSERVED
Manual procedure: Open Shared with me, inspect a project card and owner/context metadata, open the project, then inspect mission actions and access labels.
Expected: Project card opens shared-project detail; owner, Workspace, mission count and shared timestamp are displayed. The project and mission views are marked View only and expose no mutation actions.

## REQ-STARRED-FILTER
Authority: OBSERVED
Starred lists starred missions across Workspaces and supports mission-name search and Workspace filtering; view-only missions do not expose a star-toggle action. Source: `src/features/library/pages/starred-page.tsx` and `src/features/library/workspace/use-library-projects-data.ts`.

## AC-STARRED-FILTER
Authority: OBSERVED
Manual procedure: Open Starred, search a mission name, filter by Workspace, inspect the combined result, then inspect a view-only mission card.
Expected: The visible list matches both criteria; view-only mission cards have no star-toggle action. Empty and no-match states distinguish no starred items from filters with no match.

## REQ-LEARN-LINKS
Authority: OBSERVED
Learn shows two curated resource links that open the SkyTrack help center or featured article in a new tab; an enabled empty-state scenario substitutes a no-resources state. Source: `src/features/library/pages/learn-page.tsx`.

## AC-LEARN-LINKS
Authority: OBSERVED
Manual procedure: Open Learn and inspect the featured article and help-center links; inspect their targets and the source-controlled empty-state branch.
Expected: Both links target the configured SkyTrack URLs and open a new tab. When the library empty-state scenario is enabled, Learn displays “No learning resources available” instead.
