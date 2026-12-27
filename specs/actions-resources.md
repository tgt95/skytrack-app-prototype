# Resource action census and source-observed contracts

Authority is **OBSERVED** unless a section says **APPROVED**. This file describes source behavior and gaps at the inspected standalone revision. It does not imply backend integrations or Owner approval. Feature IDs are indexed in [features.json](features.json), and the durable cross-domain action index is [coverage.md](coverage.md). This contract is self-contained and does not depend on ignored task evidence. The catalog is `RECONCILED` after the G2 PASS.

## Reachable entry points and action disposition

| Entry point | Distinct user actions and current trace | Source-backed effect, failure branch, or limit |
| --- | --- | --- |
| Public app shell | Open public demo and exit: F060 / REQ-DEMO-ENTRY / AC-DEMO-ENTRY. | `src/app/App.tsx` writes/removes one local demo-entry key. This does not establish real authentication. |
| Library route parser/sidebar | Home, Projects, Recent, Worlds and detail/edit/reconstruct, Drones/new/edit, Download, Starred, Shared with me/project, Learn, Templates/detail, Docs/Documentation, AI models aliases, Logs, settings, mission routes: F016-F030, F065-F072, F076-F079; route parser `src/features/library/router.ts`. | Workspace-prefixed route is parsed only for recognized Workspace slugs and Workspace-scoped sections. Invalid/unknown routes resolve not-found. Route parsing does not establish rendered UI behavior. |
| Home | New mission F020; existing recent Mission open F094; open template list F065. | New mission opens the creation wizard; selected recent card resolves and opens its local Mission/Project context. Home limits recent cards and conditionally offers template View all. |
| Projects and Mission cards | Create/rename/delete Project F001; Project card open F095; create Mission F020; existing Mission card open F096; rename/delete/clone Mission F021-F024; star/unstar F093. | Project detail opens the selected local Project and Mission list. Project deletion asks for nested Mission count. Mission clone creates an unstarred/unshared copy in chosen Project. Snapshot save targets matching local record. Storage/permission branches are in existing contracts. |
| Mission share dialog | Invite, change View only/Editor role, remove access, copy Mission link: **F080** / REQ-MISSION-SHARE-LOCAL / AC-MISSION-SHARE-LOCAL. | `src/features/library/dialogs/mission-share-dialog.tsx` validates email/duplicate/owner, sets new access to View only, offers role/remove actions and copies an origin URL. `use-library-projects.ts` changes only local Project/Mission metadata; failed persistence does not report success. This does not establish cross-account delivery or server access. |
| Recent / Starred | Workspace and user filters; starred name search and Workspace filter: F066, F078. | Recent filter dimensions intersect; Clear resets both. Starred search is a case-insensitive name substring AND Workspace selection. Empty and no-match states differ. |
| Templates | Search, inspect detail, Use template: F067. | Filtered result opens selected detail; Use template enters Mission creation with selected template. |
| Workspace switcher/settings | Create/rename/switch/delete Workspace F016-F019; member search/add/edit/remove F029. | Resource selectors filter by Workspace. Delete has cascade/rollback behavior covered by existing F019 contracts. UI permissions do not establish service-side authorization. |
| Account menu/settings | Profile/preferences, notifications, theme, release notes, Switch account panel and logout: F060, F070; Switch panel **F082**. | Profile/preferences persist local browser values with error states; logout clears demo-entry flag. Switch account renders only current identity and no alternate choice (REQ-ACCOUNT-SWITCH-PANEL). Notification toggles/release notes are local presentation/preferences. |
| Shared entry points | Shared projects F077; `/shared-accounts/:missionId` **F081**. | Shared project cards/detail are view only. Shared mission account route resolves a local Mission and displays its name/Project plus a single Workspace owner row; this route is distinct from the mission share dialog and has no observed management action. |
| Worlds list, import and details | My/Shared tabs, search, reconstruction, GLB import lifecycle F097, ready thumbnail preview F098, Open/Edit/Delete/Export/Sync/Share/Duplicate, World calibration and revision actions: F002, F005, F083, F084, F086, F097-F099; existing REQ-WORLD-CARD-ACTIONS. | See detailed acceptance cases below. Import GLB persists bytes in browser IndexedDB and World metadata in Workspace resource storage, with rollback/error handling in `use-world-glb-import.ts`. Calibration save appends revision; dirty navigation, collision warning and save failure branches are covered by F005 contracts. |
| World spawn to Mission Home boundary | Calibrated World Take off point and Mission creation retain World link/selection: F005, F010, F020. | World calibration stores revision spawn; create wizard marks selected World Home for resolution. Per-drone Home default/edit/preview semantics are owned by the Studio action census; no duplicate Home policy is introduced here. |
| Drone list/editor | Create, edit, delete and profile controls: F004, F025-F028; filters/no Clone observation F085; composite identity F087. | Create/edit/delete persist profiles in local browser storage. Deletion is guarded by Mission references. Profile selection and mutation use approved `(workspaceId, droneId)` identity. Synthetic handler/store tests pass; rendered dialog and browser route timing remain unverified. |
| AI models | All/Shared/My tabs, import, edit, remove and reference warning: F003; AC-MODEL-CATEGORY-CONTENTS, AC-MODEL-EDIT-PERSISTENCE, AC-MODEL-IMPORT-METADATA-ONLY and AC-MODEL-REMOVAL-EFFECT. | Import stores metadata/filename/size/optional thumbnail, not ZIP bytes. Edit/remove are permission gated. Removal warning lists referencing Missions and allows removal while retaining snapshot model IDs. No model package cleanup operation exists because bytes are not stored. |
| Map-data drawer | Select files, use bundled sample, exclude/remove entries, inspect preview, import named dataset: F030; AC-MAP-BATCH-DUPLICATE. | Per-file limit, aggregate/count limit, parser errors, scene-layer requirement, IndexedDB asset save, Workspace metadata save and rollback are described below. Same-batch duplicate selection slips past the current duplicate check. |
| Address search | Suggest/select/submit address in planning: F031. | Existing F031 contract covers minimum query, provider failure, and origin-plus-geometry translation. Not re-audited as a Studio interaction in this resources slice. |
| Docs, Learn, Logs, Download and Fly | Empty Docs/alias, curated Learn links, dedicated Logs page, Download targets and Fly placeholder: F068, F071, F072, F076, F079. | Download target availability does not establish artifact availability. Fly remains a static in-development state. Learn external targets were not activated; source inspection only. |
| Account profile editor | F088 / REQ-ACCOUNT-PROFILE-MUTATION / AC-ACCOUNT-PROFILE-MUTATION | `profile-settings-user-cards.tsx`, `library.tsx`; name, username and avatar save callbacks; image validation and read failures. |
| Notifications popover | F089 / REQ-NOTIFICATION-READ-FILTER / AC-NOTIFICATION-READ-FILTER | `notifications-popover.tsx`; All/Unread/Missions/Shared/Workspace filters, one-item read toggle, Mark all; component-local state. |
| Release Notes popover | F090 / REQ-RELEASE-NOTES-POPOVER / AC-RELEASE-NOTES-POPOVER | `release-notes-popover.tsx`; bundled list and selected detail, category/date/summary/Markdown; no remote feed. |
| Workspace settings search | F091 / REQ-WORKSPACE-SETTINGS-SEARCH / AC-WORKSPACE-SETTINGS-SEARCH | Workspace table global filter and empty rows state; search does not mutate Workspace. |
| Members settings search | F092 / REQ-MEMBER-SETTINGS-SEARCH / AC-MEMBER-SETTINGS-SEARCH | Active Workspace member table global filter; search does not change membership. |
| Mission star/unstar mutation | F093 / REQ-MISSION-STAR-MUTATION / AC-MISSION-STAR-MUTATION | Editable cards toggle local Project/Mission starred state; persistence failure does not announce success; view-only cards omit control. |
| Home recent Mission open | F094 / REQ-HOME-RECENT-MISSION-OPEN / AC-HOME-RECENT-MISSION-OPEN | Existing recent card passes owning Project context to Mission route. |
| Project card open | F095 / REQ-PROJECT-CARD-OPEN / AC-PROJECT-CARD-OPEN | Project card action opens matching Project and Mission collection in Workspace context. |
| Existing Mission card open | F096 / REQ-EXISTING-MISSION-CARD-OPEN / AC-EXISTING-MISSION-CARD-OPEN | Existing Project Mission card routes to selected Mission with owner Project context. |
| World GLB import lifecycle | F097 / REQ-WORLD-GLB-IMPORT-LIFECYCLE / AC-WORLD-GLB-IMPORT-LIFECYCLE | Local asset store + Workspace metadata, checklist override, validation and save rollback/error branches. No remote upload inferred. |
| Ready World thumbnail preview | F098 / REQ-WORLD-THUMBNAIL-PREVIEW / AC-WORLD-THUMBNAIL-PREVIEW | Ready opens preview; running/failed opens progress; close does not mutate the World. |
| World model/folder path actions | F099 / REQ-WORLD-PATH-CLIPBOARD-ACTIONS / AC-WORLD-PATH-CLIPBOARD-ACTIONS | Model path and folder path copy to clipboard with rejection fallback; no native folder launch. |
| Exclusions | Developer scenario controls, test bridges, vendor internals, installed dependencies, and bundled assets as standalone user actions. | Excluded from product action count. Scenario fixtures are cited only to explain available failure branches, not counted as product controls. |

## New source-observed requirements and acceptance cases

### REQ-MISSION-SHARE-LOCAL

Authority: OBSERVED

Mission Share dialog allows the owner UI to add an email, change a listed recipient between View only and Editor, remove a recipient and copy a Mission URL. Adding an address writes a trimmed address, `shared: true`, and default `view-only` role to local Project/Mission data. Invalid/owner/duplicate addresses are rejected. Role and removal update local metadata. A failed Project save does not announce successful change. The origin URL copy reports clipboard success or failure. None of these branches establishes remote delivery or authorization.

Source: `src/features/library/dialogs/mission-share-dialog.tsx:35-205`; `src/features/library/workspace/use-library-projects.ts:208-315`.

### AC-MISSION-SHARE-LOCAL

Authority: OBSERVED

Manual procedure: On an isolated origin, open Share for a disposable Mission. Try malformed email, owner email and duplicate email; add a new address; change its role both ways; remove it; and exercise Copy link with clipboard available/unavailable. Inspect only the local Project record.

Expected: Invalid/owner/duplicate entries do not mutate; add stores normalized recipient role as View only; role/remove update local `sharedWith/sharedRoles`; copy action reports clipboard result. No remote share delivery is inferred.

### REQ-SHARED-MISSION-ACCOUNT-DETAIL

Authority: OBSERVED

`/shared-accounts/:missionId` resolves a matching local Mission. When found, page heading is “Shared accounts,” context shows Mission and Project, and the list contains the current Workspace owner row. Back returns to the prior Library area. When no matching Mission exists, the source does not provide a shared account record.

Source: `src/features/library/router.ts:159-160`; `src/features/library/library.tsx:317-327`; `src/features/library/pages/shared-pages.tsx:23-75`.

### AC-SHARED-MISSION-ACCOUNT-DETAIL

Authority: OBSERVED

Manual procedure: Open a local Mission's shared-account route, inspect heading/context/list and activate Back. Repeat with an unknown Mission ID.

Expected: Matching record shows Mission/Project labels and the current Workspace owner row; Back returns to Library. Unknown ID does not show a matching shared record. This page does not establish access management beyond its rendered row.

### REQ-ACCOUNT-SWITCH-PANEL

Authority: OBSERVED

The Account Switch panel displays only current account identity and current-selection indicator. No alternate account row or selection callback is present in the inspected panel implementation. This observation does not decide whether a multi-account switching flow is in product scope.

Source: `src/features/library/dialogs/account-menu-dialogs.tsx:240-270`.

### AC-ACCOUNT-SWITCH-PANEL

Authority: OBSERVED

Manual procedure: Open account menu → Switch account and inspect all choices/actions, then dismiss.

Expected: Current source contains one current-identity row and no alternate account choice; scope remains unresolved.

### REQ-WORLD-RECONSTRUCTION-LOCAL-SIM

Authority: OBSERVED

The reconstruction dialog accepts a selected video or image set and name, then stores a Workspace World job record containing lane, filename/size/count and synthetic progress stages. The `File` bytes are not passed to the persisted job record. A local interval advances the job through synthetic progress to ready, or a scenario can create a failure; retry and cancel update local job metadata. No reconstruction service call is present in these handlers.

Source: `src/features/library/worlds/world-reconstruct-dialog.tsx:58-109`; `worlds-route-page.tsx:112-126`; `world-reconstruction-simulation.ts:9-119`.

### AC-WORLD-RECONSTRUCTION-LOCAL-SIM

Authority: OBSERVED

Manual procedure: On an isolated origin, select a synthetic capture and start reconstruction; inspect World state through progress/completion. Repeat with failure scenario, Retry and Cancel. Inspect persisted World fields and network-independent source behavior.

Expected: A local World/job record is stored with metadata, progress is synthetic and local, failure/retry/cancel update local state, and no input capture bytes are persisted by this flow. This is not a runtime acceptance claim.

### REQ-WORLD-UPGRADE-CONTROL

Authority: OBSERVED

My Worlds displays an Upgrade button beside the cloud-storage meter, but its button has no click handler or link in the page source. This is current availability/effect observation only, not a requirement for an upgrade flow.

Source: `src/features/library/worlds/worlds-route-page.tsx:174-188`.

### AC-WORLD-UPGRADE-CONTROL

Authority: OBSERVED

Manual procedure: Activate Upgrade from My Worlds and inspect URL and visible state.

Expected: Inspected implementation has no handler; no route/state effect is defined. Do not infer an intended destination.

### REQ-DRONE-LIBRARY-FILTER

Authority: OBSERVED

Drones list intersects name substring, All/Shared/My category and source/owner filter. Shared category excludes SkyTrack and current user's own profiles; My matches current owner. Filter controls are transient page state; no combined Clear control is provided. Cards offer Edit and Delete only when profile ownership grants access; no Clone/Duplicate control is present.

Source: `src/features/library/pages/drones-page.tsx:114-139,181-203,240-263`.

### AC-DRONE-LIBRARY-FILTER

Authority: OBSERVED

Manual procedure: On a Workspace with synthetic owner/source variants, combine text, Shared/My and source filters, clear each control separately, then inspect an editable card's More menu.

Expected: Visible rows are the intersection of all dimensions; no-match state appears when intersection is empty; editable card exposes Edit/Delete and no Clone control. This records current behavior, not a product decision on cloning.

### REQ-WORLD-LIBRARY-FILTER

Authority: OBSERVED

Worlds list filters the active My/Shared collection by case-insensitive substring of World name or World code. Switching tabs changes the collection while the text query remains in page state. No reset-all action is present.

Source: `src/features/library/worlds/worlds-route-page.tsx:95-103,162-171`.

### AC-WORLD-LIBRARY-FILTER

Authority: OBSERVED

Manual procedure: Search for a World by a partial code and a partial name, change My/Shared tab while a query remains, then clear the query.

Expected: Rows match either name or code within active tab; tab change preserves text query; clearing query restores active-tab rows.

## Additional acceptance cases on existing requirements

### AC-WORLD-EXPORT-SURFACE-FALLBACK

Authority: OBSERVED

Manual procedure: On isolated data with no readable GLB asset, activate card Export, then World detail Export GLB and Export SDF. Repeat card export with an available GLB.

Expected: Card export uses stored GLB when available, else generated fallback SDF; detail GLB export reports unavailable/error, while detail SDF generates two files. No download was executed in this census. Link to existing `REQ-WORLD-CARD-ACTIONS` (F002).

### AC-WORLD-SYNC-SHARE-EFFECT

Authority: OBSERVED

Manual procedure: From My Worlds, activate Sync, inspect navigation and dialog; exercise normal, blocked-metadata, plan/storage and persistence failure states; then share a synced World and inspect local record.

Expected: Card Sync routes to detail and the detail dialog simulates progress/local status persistence. Plan/storage block or save failure reports failed state; retry is unavailable for plan/storage blocker. “Strip blocked metadata & sync” advances to upload phase without a source-side metadata transform. Share writes local `sharedToWorkspace` flag; no network effect is implemented in this handler. Link to existing `REQ-WORLD-CARD-ACTIONS` (F002).

### AC-WORLD-SHARED-DUPLICATE-FAILURE

Authority: OBSERVED

Manual procedure: Open Shared World detail and activate Duplicate with normal storage, then repeat with a synthetic resource-save failure. Inspect destination row and announcement.

Expected: On success a distinct local World copy is created. On failed persistence the current handler still announces success and changes to My Worlds with no new record. This false-success path is a discrepancy; it is not a passing acceptance. Link to existing `REQ-WORLD-CARD-ACTIONS` (F002).

### AC-MODEL-CATEGORY-CONTENTS

Authority: OBSERVED

Manual procedure: Switch All, Shared and My model tabs and compare visible items to origin/upload source. Inspect whether a name search is available.

Expected: All includes SkyTrack, Workspace-origin and uploaded records; Shared includes Workspace-origin records; My includes uploaded records. No model name search control is present. Link to `REQ-MODEL-ACCESS` (F003).

### AC-MODEL-EDIT-PERSISTENCE

Authority: OBSERVED

Manual procedure: Open an editable model, change name and description, try blank/duplicate name and trigger isolated storage failure. Inspect the dialog, toast and resource record.

Expected: Save trims values and successful metadata save closes dialog; duplicate/blank/storage failure retains dialog and shows error. Source UI duplicate check compares all displayed categories while persistence hook checks Workspace-scoped model records; verify this boundary before asserting exact cross-origin uniqueness. Link to `REQ-MODEL-ACCESS` (F003).

### AC-MODEL-IMPORT-METADATA-ONLY

Authority: OBSERVED

Manual procedure: Select invalid extension, valid synthetic ZIP, duplicate name, invalid/oversized thumbnail and simulate metadata-save failure. Inspect local storage payload and dialog feedback.

Expected: ZIP extension/name and optional image/10 MB limit are checked; only filename, size, model metadata and optional rendered thumbnail are persisted, not ZIP bytes or inferred package validation. Save failure keeps import form available and reports resource storage error. Link to `REQ-MODEL-IMPORT` (F003).

### AC-MODEL-REMOVAL-EFFECT

Authority: OBSERVED

Manual procedure: Remove an unreferenced model and a model referenced in a Mission. Inspect confirmation, Workspace model record and saved Mission settings.

Expected: Reference warning lists Project/Mission and permits explicit removal; only model metadata record is removed, saved Mission model ID remains. No ZIP cleanup is performed because bytes are never persisted. A storage failure should retain confirmation and model; link to existing `REQ-MODEL-DELETE` and `REQ-AI-MODEL-REMOVAL-STORAGE-FAILURE-KEEPS-CONFIRMATION` (F003).

### AC-MAP-BATCH-DUPLICATE

Authority: OBSERVED

Manual procedure: In one file-selection batch, select two supported files with identical filename and byte size. Compare to selecting the second duplicate in a later batch. Inspect list count, error message and eventual dataset payload.

Expected contract: duplicate selections are rejected and one copy remains. Current source checks only previously stored drawer entries, not files already accepted during the same batch; therefore same-batch duplicate can be retained and the observed code conflicts with existing `REQ-MAP-IMPORT` / AC-MAP-IMPORT (F030). Static discrepancy; no execution is claimed.

## APPROVED Drone identity dependency and implementation evidence

The Owner-approved `REQ-DRONE-IDENTITY-SCOPE` and `AC-DRONE-IDENTITY-SCOPE` remain the source of product meaning: identity is `(workspaceId, droneId)`. No migration is authorized. Current deterministic implementation evidence is recorded in T-771. The composite-key tests pass on synthetic inputs; the first G1 review returned stale documentation for correction. This does not establish rendered dialog or browser route-timing behavior.

Current source resolves pending deletion selection by both fields and active Workspace at `src/features/library/workspace/use-workspace-resources.ts:106-109`. Edit rejects a draft outside the active Workspace, validates the owner and maps only the matching pair at `:145-175`. Delete requires active Workspace, equality with the pending composite key, zero references and owner access, then filters only the matching pair at `:180-195`. The card passes the selected profile key from `src/features/library/library.tsx:560`; `use-drone-profile-route.ts:51-65` resolves against active-workspace profiles and resets a stale editor when the same ID resolves in another Workspace. `resource-mission-references.ts:28-54` scopes Projects by profile Workspace and matches Mission-local Drone ID. `tests/drone-workspace-identity.test.cjs` passes synthetic tests for both record orders, warning target, reference block, pair-scoped mutation, stale actions, persistence and reload. The historical first-match and cross-Workspace deletion at `9765722` remains recorded under DEBT-ID and AC-COLLISION; it is not current behavior or evidence of a real-data collision.

The integrated catalog links F004 (delete/reference guard), F020 (Mission create metadata) and F025 (profile create/edit) to the approved identity requirement and AC where applicable. DEBT-ID remains unresolved until corrected documentation passes independent review. Its policy is resolved; deterministic synthetic implementation assertions pass. Browser dialog rendering and Workspace-switch route-effect timing remain separate runtime evidence gaps. No migration is authorized, and no real-data collision is claimed.


## Additional G2 reconciliation contracts

### REQ-ACCOUNT-PROFILE-MUTATION

Authority: OBSERVED

Profile settings edit display name and user name, save through account state, and accept an image avatar; invalid image type/size/read errors are announced and callback failure does not close the edit dialog or install an avatar preview.

Source: `src/features/library/account/profile-settings-user-cards.tsx:85-105; src/features/library/account/use-library-account-settings.ts:45-67; src/features/library/library.tsx:463-468`.

### AC-ACCOUNT-PROFILE-MUTATION

Authority: OBSERVED

Manual procedure: Open Settings → Profile, edit both profile fields and save; attempt a supported and unsupported/oversize avatar; inspect persistence and error feedback.

Expected: Successful profile save closes the edit dialog; successful avatar callback updates preview. Unsupported type, over-12-MB image, unreadable file or false callback does not claim success. Verify profile/avatar persistence separately; no server account sync is inferred.

### REQ-NOTIFICATION-READ-FILTER

Authority: OBSERVED

Notification popover filters local fixture rows by All, Unread, Missions, Shared or Workspace; toggles one item between read/unread and marks all read, disabling Mark all when unread count is zero.

Source: `src/features/library/account/notifications-popover.tsx:45-69,95-160`.

### AC-NOTIFICATION-READ-FILTER

Authority: OBSERVED

Manual procedure: Open Notifications, visit every filter, toggle one notification twice, then mark all read and inspect unread count/disabled state.

Expected: Visible rows match selected filter; per-item action toggles its read state; Mark all sets all rows read and is disabled at zero unread. State is component-local; persistence is not inferred.

### REQ-RELEASE-NOTES-POPOVER

Authority: OBSERVED

Release Notes opens bundled local notes; selecting an entry opens its detail with category, date, summary and rendered Markdown, and closing detail clears the selection.

Source: `src/features/library/account/release-notes-popover.tsx:48-137`.

### AC-RELEASE-NOTES-POPOVER

Authority: OBSERVED

Manual procedure: Open Release Notes, inspect list entries, select one, inspect its metadata/content, close detail and popover.

Expected: Bundled release entries are listed; selected entry detail displays its metadata and content; close returns to the list/popover. No remote release feed is inferred.

### REQ-WORKSPACE-SETTINGS-SEARCH

Authority: OBSERVED

Workspace settings table search sets the table global filter and narrows visible Workspace rows without mutating Workspace records.

Source: `src/features/library/account/workspaces-settings-page.tsx:174-185; src/features/library/account/settings-data-table-controls.tsx:6-24`.

### AC-WORKSPACE-SETTINGS-SEARCH

Authority: OBSERVED

Manual procedure: Open Settings → Workspaces, search for a partial and non-matching Workspace name, then clear the query.

Expected: Rows reflect the table search; no match shows the configured empty message; clearing restores rows. Search is a view filter only.

### REQ-MEMBER-SETTINGS-SEARCH

Authority: OBSERVED

Members settings table search sets the table global filter over rows for the active Workspace; the search control does not itself add, edit or remove members.

Source: `src/features/library/account/members-settings-page.tsx:107-132; src/features/library/account/settings-data-table-controls.tsx:6-24`.

### AC-MEMBER-SETTINGS-SEARCH

Authority: OBSERVED

Manual procedure: Open Settings → Members for a Workspace, search for a matching and non-matching member, then clear the query.

Expected: Visible member rows follow the current query and active Workspace; clearing restores that Workspace member list. Search does not mutate membership.

### REQ-MISSION-STAR-MUTATION

Authority: OBSERVED

Editable Mission cards toggle the mission starred flag in the local Project record and announce only after successful commit; view-only cards omit the toggle.

Source: `src/features/library/workspace/use-library-projects-data.ts:118-136; src/features/library/pages/home-page.tsx:120-135; src/features/library/pages/recent-page.tsx:162-177`.

### AC-MISSION-STAR-MUTATION

Authority: OBSERVED

Manual procedure: Star and unstar an editable Mission from Home or Recent, reload and inspect Starred membership; attempt available storage failure handling and inspect announcement/state.

Expected: Successful commit changes starred state and matching acknowledgement; save failure leaves persisted state unchanged without success announcement. View-only card exposes no mutation. No cross-account delivery is inferred.

### REQ-HOME-RECENT-MISSION-OPEN

Authority: OBSERVED

Selecting a recent Mission card from Home opens that existing local Mission in its owning Project/Workspace context.

Source: `src/features/library/pages/home-page.tsx:113-145; src/features/library/workspace/use-library-projects-data.ts:97-105`.

### AC-HOME-RECENT-MISSION-OPEN

Authority: OBSERVED

Manual procedure: From Home, open a recent Mission card and inspect the resulting Project/Mission route and loaded Mission identity.

Expected: The selected existing Mission opens with the matching Project context. This is a route/load behavior; data persistence is not changed by opening.

### REQ-PROJECT-CARD-OPEN

Authority: OBSERVED

Selecting a Project card from Projects or a Project action from Home/Recent routes to the matching Project detail in its Workspace.

Source: `src/features/library/pages/home-page.tsx:120-124; src/features/library/pages/recent-page.tsx:162-166; src/features/library/workspace/use-library-projects-data.ts:87-95`.

### AC-PROJECT-CARD-OPEN

Authority: OBSERVED

Manual procedure: Open a Project card from Projects or a Project action from Home/Recent; inspect selected Workspace, Project identity and Mission list.

Expected: The route resolves the selected Project and shows its Mission collection; opening does not mutate Project or Mission data.

### REQ-EXISTING-MISSION-CARD-OPEN

Authority: OBSERVED

Selecting an existing Mission card opens the referenced local Mission and passes its owner Project context to the route handler.

Source: `src/features/library/project-pages.tsx:172-193; src/features/library/workspace/use-library-projects-data.ts:97-115`.

### AC-EXISTING-MISSION-CARD-OPEN

Authority: OBSERVED

Manual procedure: From the Projects Mission list, open an existing Mission card and inspect route, Mission ID, Project name and loaded content.

Expected: The selected Mission and owning Project context are loaded. No edit or persistence is implied by opening.

### REQ-WORLD-GLB-IMPORT-LIFECYCLE

Authority: OBSERVED

World Import validates a selected GLB and checklist, imports bytes to local browser asset storage, saves Workspace World metadata, and rolls back newly stored asset on metadata failure; asset cleanup failure is separately surfaced.

Source: `src/features/library/worlds/world-import-dialog.tsx:190-213,237-260; src/features/library/worlds/use-world-glb-import.ts`.

### AC-WORLD-GLB-IMPORT-LIFECYCLE

Authority: OBSERVED

Manual procedure: Use a disposable World and valid synthetic GLB, inspect checklist and override a blocker to continue; exercise invalid file and metadata-save failure paths; inspect asset/record state after each.

Expected: Valid import creates local GLB asset and Workspace World metadata; failed validation or metadata write does not leave a new record, successful rollback removes new asset, and cleanup failure reports the leftover asset. No remote upload or reconstruction is inferred.

### REQ-WORLD-THUMBNAIL-PREVIEW

Authority: OBSERVED

A ready World thumbnail opens a preview dialog and closing it clears preview selection; running or failed Worlds route to progress instead.

Source: `src/features/library/worlds/worlds-route-page.tsx:218-219,267-275,298`.

### AC-WORLD-THUMBNAIL-PREVIEW

Authority: OBSERVED

Manual procedure: Open a ready World thumbnail preview and close it; repeat for a running or failed World.

Expected: Ready World opens preview and close returns to list without record mutation; running/failed thumbnail opens progress detail rather than preview.

### REQ-WORLD-PATH-CLIPBOARD-ACTIONS

Authority: OBSERVED

World calibration exposes Copy model path and Open folder; both attempt clipboard writes. Copy model path reports promise resolve/reject, while missing clipboard is not handled. Open folder reports copied path on resolve and textual fallback on rejection; missing clipboard yields no fallback. Open folder does not launch a native file manager.

Source: `src/features/library/worlds/world-calibration-overview-panel.tsx:235-255; src/features/library/worlds/world-calibration-workspace-exports.ts:8-22`.

### AC-WORLD-PATH-CLIPBOARD-ACTIONS

Authority: OBSERVED

Manual procedure: In World calibration, activate Copy model path and Open folder with clipboard promise resolving, rejecting, and with `navigator.clipboard` absent.

Expected: Copy model path reports promise resolve/reject; absent clipboard has no defined handler feedback. Open folder reports copied path on resolve and textual fallback on rejection; absent clipboard does not trigger a fallback. No native folder launch is inferred.
