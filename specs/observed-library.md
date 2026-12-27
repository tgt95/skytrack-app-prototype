# Observed library behavior

Static inspection, 2026-12-26, working tree based on 57be6bc with local edits. Use disposable records for the checks below. These scenarios have no runtime verdict.

## REQ-WORKSPACE-CREATE

Authority: OBSERVED

Creating a Workspace trims and requires its name, derives a normalized unique slug, creates it with Admin role and Community plan, adds a Blank space World, persists the registry, and switches to it.

Source: `src/features/library/workspace/workspace-data.ts:277` · F016

## AC-WORKSPACE-CREATE

Authority: OBSERVED

Manual procedure: Open the Workspace switcher, create a Workspace with surrounding whitespace, then inspect the active Workspace and registry record; repeat with a colliding normalized name.

Expected: The new Workspace is active with trimmed name, unique slug, Admin/Community defaults, and Blank space; an empty name is rejected.

## REQ-WORKSPACE-RENAME

Authority: OBSERVED

Workspace rename requires a non-empty name and Admin actor and target roles; the active Workspace refreshes after a successful rename, while failures remain in the dialog with an error.

Source: `src/features/library/workspace/library-workspace-switcher.tsx:123` · F017

## AC-WORKSPACE-RENAME

Authority: OBSERVED

Manual procedure: As an Admin, rename the active and an inactive Workspace; then inspect the role guard and empty-name path.

Expected: The selected Workspace name is updated and persisted; empty or unauthorized rename leaves the name unchanged and reports an error.

## REQ-WORKSPACE-SWITCH

Authority: OBSERVED

Selecting a Workspace changes the active Workspace; the active Workspace ID is stored locally and project lists filter by Workspace ID, treating legacy projects without an ID as the default Workspace.

Source: `src/features/library/workspace/use-library-projects-data.ts:25` · F018

## AC-WORKSPACE-SWITCH

Authority: OBSERVED

Manual procedure: Switch between two Workspaces containing distinct Projects, reload each, and open a Project from the other Workspace.

Expected: Only the selected Workspace's Projects appear; selection survives reload, and opening a Project activates its owning Workspace.

## REQ-WORKSPACE-DELETE

Authority: OBSERVED

Seed Workspaces and the last Workspace are protected. Deleting a disposable Workspace removes its Projects and other scoped resources before registry removal and selects a remaining Workspace.

Source: `src/features/library/workspace/delete-workspace.ts:54` · F019

## AC-WORKSPACE-DELETE

Authority: OBSERVED

Manual procedure: Inspect deletion guards and, in an isolated origin, delete a disposable Workspace while recording its Project records.

Expected: Seed and last-Workspace deletion are rejected. On success the registry entry and scoped Projects disappear while other Workspaces retain their Projects.

## REQ-PROJECT-WRITE

Authority: OBSERVED

Creating a Project assigns a local ID and active Workspace ID and starts with no missions; renaming updates the selected Project name and persists through the project store.

Source: `src/features/library/workspace/use-library-projects.ts:99` · F001

## AC-PROJECT-WRITE

Authority: OBSERVED

Manual procedure: Create a Project in one Workspace, rename it, switch Workspace, and return.

Expected: The Project name and Workspace ownership persist; it appears only in its owning Workspace.

## REQ-PROJECT-DELETE

Authority: OBSERVED

Project deletion confirmation names the Project and exact nested mission count; confirming removes the Project and all nested missions from the local Project store.

Source: `src/features/library/dialogs/library-mission-dialogs.tsx:230` · F001

## AC-PROJECT-DELETE

Authority: OBSERVED

Manual procedure: Inspect delete confirmation for a Project with zero, one, and multiple missions, then confirm deletion of a disposable Project.

Expected: The copy reports the correct count and pluralization; after confirmation the Project and its nested missions are absent.

## REQ-MISSION-CREATE

Authority: OBSERVED

The create wizard creates a local Mission in its selected Project with title, World/type, vehicle and Drone ID metadata, then opens the new Mission; optional World and map layer IDs are retained.

Source: `src/features/library/workspace/use-library-projects.ts:180` · F020

## AC-MISSION-CREATE

Authority: OBSERVED

Manual procedure: Create a Mission from a Project using the wizard and inspect its Library record and opened route.

Expected: A new Mission record appears in the chosen Project with the submitted metadata and the Studio opens that Mission.

## REQ-MISSION-RENAME

Authority: OBSERVED

Mission rename updates the name and updatedAt timestamp in the owning Project and announces success only after the Project store save succeeds.

Source: `src/features/library/workspace/use-library-projects.ts:74` · F021

## AC-MISSION-RENAME

Authority: OBSERVED

Manual procedure: Rename a disposable Mission, then inspect its owning Project record and storage-failure handling.

Expected: The Mission name and updatedAt value change on successful save; failed save keeps the dialog open and reports a storage error.

## REQ-MISSION-DELETE

Authority: OBSERVED

Confirming Mission deletion removes only the selected Mission from its owning Project and persists the change.

Source: `src/features/library/workspace/use-library-projects.ts:122` · F022

## AC-MISSION-DELETE

Authority: OBSERVED

Manual procedure: Delete one Mission from a Project with multiple Missions and inspect the remaining Project contents.

Expected: The selected Mission is absent and sibling Missions remain; failed persistence does not close the dialog or report success.

## REQ-MISSION-CLONE

Authority: OBSERVED

Cloning a Mission lets the user choose a target Project, creates a new Mission ID and matching snapshot identity, appends a copy suffix, and clears starred/shared flags.

Source: `src/features/library/workspace/use-library-projects.ts:147` · F023

## AC-MISSION-CLONE

Authority: OBSERVED

Manual procedure: Clone a disposable Mission to another Project and inspect both records and the copied snapshot identity.

Expected: The source is unchanged and the target contains a distinct unstarred, unshared copy whose internal snapshot ID and name match its Library record.

## REQ-SNAPSHOT-STORE

Authority: OBSERVED

Saving a Studio snapshot updates matching Library mission metadata, serialized mission data, and updatedAt while preserving other Mission records; it returns failure when no matching Mission or browser storage is unavailable.

Source: `src/features/library/database/store.ts:338` · F024

## AC-SNAPSHOT-STORE

Authority: OBSERVED

Manual procedure: Save a changed Mission snapshot and inspect the Library record, then inspect a missing ID and storage-failure path.

Expected: The matching Mission receives the snapshot and metadata; unrelated records remain unchanged and unavailable storage is surfaced as failure.

## REQ-DRONE-SENSORS

Authority: OBSERVED

Drone profile editing supports sensor records and sensor-noise fields, calibration source with measured date and mass properties, and appearance selection/import; adding or editing these values updates the draft until Save.

Source: `src/features/library/drone-profile/drone-onboarding-fields.tsx:128` · F025

## AC-DRONE-SENSORS

Authority: OBSERVED

Manual procedure: Open an editable Drone profile, inspect Sensors, Calibration and Appearance sections, edit values, cancel, then repeat and save.

Expected: Sensor and onboarding values are represented in the saved profile only after Save; measured calibration exposes editable date and physical properties, while derived mode presents those values as read-only.

## REQ-DRONE-GEOMETRY

Authority: OBSERVED

Drone profile geometry edits update a draft and live calculated mass, payload mass and thrust ratio; invalid geometry retains the last valid preview and blocks Save with focused validation feedback.

Source: `src/features/library/drone-profile/drone-profile-editor-page.tsx:106` · F026

## AC-DRONE-GEOMETRY

Authority: OBSERVED

Manual procedure: Edit geometry and payload values, enter an invalid value, and attempt to save without leaving the editor.

Expected: Calculated values follow valid geometry; an invalid field is identified and focused, Save does not persist, and preview continues using the last valid geometry.

## REQ-DRONE-PRESET

Authority: OBSERVED

Choosing a starting archetype or size applies its generated profile configuration; when custom edits exist, switching starting profile is deferred behind confirmation to avoid replacing the draft silently.

Source: `src/features/library/drone-profile/drone-profile-editor-page.tsx:172` · F027

## AC-DRONE-PRESET

Authority: OBSERVED

Manual procedure: Choose a starting profile, edit a field, choose a different profile, then inspect the confirmation and resulting draft.

Expected: A clean draft changes immediately; a customized draft remains intact until the user confirms replacement.

## REQ-DRONE-TUNING

Authority: OBSERVED

Manual PID tuning exposes 12 basic rate gains and an optional eight position/velocity gains; controls reset outer gains, apply initial estimates, or reset all gains. Flight-tuning actions remain disabled and explain that a saved Drone and running simulation are prerequisites.

Source: `src/features/library/drone-profile/drone-tuning-fields.tsx:52` · F028

## AC-DRONE-TUNING

Authority: OBSERVED

Manual procedure: Inspect basic and advanced PID settings and reset controls; inspect Flight tuning buttons and their status text.

Expected: Advanced settings can be shown without discarding values, reset controls target the stated gain sets, and the three automated tuning actions are disabled with the prerequisite status visible.

## REQ-WORLD-REGISTER

Authority: OBSERVED

World create/edit requires a non-empty name; create also requires a GLB file. A Registered World additionally requires either a same-Workspace saved 2D source Mission or a user-entered flight reference, plus a reconstruction reference. These references are metadata and do not establish that flight or reconstruction assets were verified.

Source: `src/features/library/dialogs/workspace-resource-dialogs.tsx:123` · F002

## AC-WORLD-REGISTER

Authority: OBSERVED

Manual procedure: Open World create/edit, inspect available source Mission options, try incomplete Registered metadata, then enter valid source and reconstruction references and save.

Expected: Incomplete required fields block save with field errors; valid registration retains the selected source and reconstruction reference as World metadata.

## REQ-WORLD-DELETE

Authority: OBSERVED

Deleting a World referenced by a same-Workspace Mission is blocked; the confirmation lists affected Mission and Project names and requires reassigning or archiving first. Lookup supports stable World IDs and legacy World-name references.

Source: `src/features/library/dialogs/library-resource-dialogs-host.tsx:167` · F002

## AC-WORLD-DELETE

Authority: OBSERVED

Manual procedure: Inspect a referenced and unreferenced World deletion dialog and the reference lookup for a legacy Mission without worldId.

Expected: Referenced deletion is disabled and affected Missions are listed; an unreferenced World can be confirmed for deletion.

## REQ-MODEL-ACCESS

Authority: OBSERVED

AI model library separates All, Shared, and My models. SkyTrack models are read-only; shared Workspace model editing depends on the edit-shared permission and uploader identity; user-uploaded models are manageable.

Source: `src/features/library/workspace/use-ai-model-access.ts:17` · F003

## AC-MODEL-ACCESS

Authority: OBSERVED

Manual procedure: Inspect All/Shared/My tabs and open SkyTrack, shared, and uploaded model cards as users with and without shared-model edit permission.

Expected: Cards appear in the corresponding categories and only models allowed by origin, permission, and ownership expose edit/delete actions.

## REQ-MODEL-IMPORT

Authority: OBSERVED

Import requires a ZIP file and unique non-empty Workspace model name; it stores package filename and byte size with model metadata and optional processed thumbnail, not package bytes. The flow does not validate, execute, upload, or deploy package contents.

Source: `src/features/library/dialogs/import-ai-model-dialog.tsx:127` · F003

## AC-MODEL-IMPORT

Authority: OBSERVED

Manual procedure: Inspect ZIP/name validation and the import callback payload; compare persisted model fields with the selected package file.

Expected: Invalid extension, empty name, or duplicate name blocks import; a valid import persists metadata and package reference fields without package bytes or execution.

## REQ-MODEL-DELETE

Authority: OBSERVED

AI model mission references are found from Mission snapshot workflow model IDs within the selected Workspace; deletion requires management access and a reference warning presents affected Missions before confirmation.

Source: `src/features/library/workspace/resource-mission-references.ts:70` · F003

## AC-MODEL-DELETE

Authority: OBSERVED

Manual procedure: Inspect an AI model referenced by a saved Mission workflow and an unreferenced model in the delete dialog.

Expected: The referenced model warning lists affected Mission and Project names before confirmation; unauthorized removal is rejected.

## REQ-WORKSPACE-MEMBERS

Authority: OBSERVED

Workspace member changes require an Admin; duplicate email additions are rejected, and the current user and Owner cannot be removed or reassigned. Member records are stored per Workspace in local browser storage.

Source: `src/features/library/workspace/workspace-members.ts:239` · F029

## AC-WORKSPACE-MEMBERS

Authority: OBSERVED

Manual procedure: Inspect member add, role update, and removal paths as Admin and Member; attempt to modify Owner/current-user entries and add a duplicate email.

Expected: Admin changes persist per Workspace; non-Admin and protected-member changes fail, and duplicate email is rejected.

## REQ-MAP-IMPORT

Authority: OBSERVED

Map data import inspects selected files, rejects duplicates, limits a selection to 100 files and 50 MB total, and requires a name plus at least one non-empty scene feature layer. Included file content and metadata are saved to a Workspace-scoped dataset record.

Source: `src/features/library/dialogs/map-data-import-drawer.tsx:73` · F030

## AC-MAP-IMPORT

Authority: OBSERVED

Manual procedure: Inspect valid and invalid file selection paths, selection limits, feature-layer requirement, and the dataset save callback payload.

Expected: Duplicate, over-limit, unreadable, or scene-empty submissions report errors; a valid named set is passed to the Workspace-scoped save path.

## REQ-SNAPSHOT-SAVE

Authority: OBSERVED

Saving updates only the matching local Library mission record with serialized mission data and metadata, reports missing record or storage failure, and marks the saved baseline only after storage succeeds.

Source: `src/features/studio/use-studio-actions.ts:124` · F043

## AC-SNAPSHOT-SAVE

Authority: OBSERVED

Manual procedure: Save an edited mission with a matching Library record, then inspect a storage failure and an unlinked mission state.

Expected: A successful save updates the matching record and clears the dirty marker; missing-record or storage failures announce that save failed and do not mark the document saved.

## REQ-WORLD-STEPS

Authority: OBSERVED

The calibration workspace exposes a fixed step destination model; read-only Worlds may navigate, while reconstruction-locked Worlds block calibration destinations other than Overview and Library.

Source: `src/features/library/worlds/world-calibration-workspace.tsx:124` · F005

## AC-WORLD-STEPS

Authority: OBSERVED

Manual procedure: Open a registered World calibration workspace and move between Overview, Ground, Scale, Location and Spawn. Repeat with a reconstruction-locked World and attempt a calibration step.

Expected: The selected step changes for an editable World. A reconstruction-locked World remains on Overview or returns to Library when a locked step is requested.

## REQ-WORLD-ADJUST

Authority: OBSERVED

Ground controls edit tilt and yaw, offer preset rotations, and center the ground on the grid; read-only mode disables these controls.

Source: `src/features/library/worlds/world-calibration-ground-panel.tsx:80` · F005

## AC-WORLD-ADJUST

Authority: OBSERVED

Manual procedure: On Ground, change tilt and yaw, apply a rotation preset and Center ground. Repeat on a read-only World.

Expected: Editable transform values update and Center resets offsets or invokes the ground-centering action; read-only controls cannot change values.

## REQ-WORLD-MEASURE

Authority: OBSERVED

Picking two 3D points and entering their real distance computes uniform scale; a valid positive manual scale factor overrides the computed factor.

Source: `src/features/library/worlds/world-calibration-workspace.tsx:192` · F005

## AC-WORLD-MEASURE

Authority: OBSERVED

Manual procedure: On Scale, pick points A and B, enter a real distance, then enter a positive manual scale factor and try a nonpositive value.

Expected: The measured distance and uniform scale update from both points and real distance. A positive manual factor takes effect; nonpositive input does not replace the scale.

## REQ-WORLD-SAVE

Authority: OBSERVED

Saving dirty calibration appends a World revision. A failed persistence attempt reports an error and keeps the workspace open; leaving dirty state offers save, discard or cancel, and spawn collision gates the save path.

Source: `src/features/library/worlds/world-calibration-workspace.tsx:149` · F005

## AC-WORLD-SAVE

Authority: OBSERVED

Manual procedure: Edit a calibration value, use Save, then repeat with persistence unavailable; edit again and navigate away, exercising each dirty-state choice. Set or pick a colliding spawn before Save.

Expected: Successful Save appends a revision and clears dirty state. Failed persistence shows an error without navigating. Cancel stays in the editor, Discard restores the initial values, and Save follows the collision review/override dialog.

## REQ-DEMO-ENTRY

Authority: OBSERVED

Entering the public demo persists the entry flag locally until exit clears it.

Source: `src/app/App.tsx:10` · F060

## AC-DEMO-ENTRY

Authority: OBSERVED

Manual procedure: Open the demo in a fresh browser profile, reload, exit and reload again.

Expected: First reload keeps the demo open. After exit the entry screen returns.
