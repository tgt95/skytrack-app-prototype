# F004 · Which missions prevent deleting a Drone?

A profile owner needs to see which missions would lose a selected Drone. Start in **Library / Drones**, choose **Delete** on an owned card, then inspect the confirmation. Cancel leaves the profile in place. A reference blocks confirmation even for an owner.

The **lookup** below is portable and deterministic. The surrounding UI and storage paths describe source observations at app revision `9765722`. The scope excludes active flight, unsaved changes outside the supplied projects, other resource types and any automatic reassignment. Only the ownership policy has dated Owner approval here.

## DEC-ACCESS

Authority: APPROVED

On 2026-12-02 the Owner requested AI-model-style access on Drone cards (T-566). SkyTrack and other members' profiles stay read-only. The accepted task covers owner actions and mutation paths. No decision on ID collisions or matching legacy data was recorded in that 2026-12-02 request; the policy was later approved in DEC-DRONE-HOME-AND-IDENTITY on 2026-12-26.

## REQ-ACCESS

Authority: APPROVED

Only the current user's profiles expose Edit and Delete. Other members' and SkyTrack profiles remain visible and read-only. Reject an unauthorized change even through a direct edit route or persistence callback. See DEC-ACCESS.

Observed implementation detail at `9765722`: `canManageDroneProfile` requires a nonempty current account name exactly equal to `ownerName`, excluding the literal `SkyTrack`. An absent owner fails. `DronesPage` gates actions, `useDroneProfileRoute` gates editing and `useWorkspaceResources` checks ownership again on mutation.

## Lookup inputs

Use the following projections of the stored records. Extra fields are immaterial. The finder receives projects as loaded, after any store normalization. It does not read browser state or augment the supplied records.

## ENT-WORKSPACE

Authority: OBSERVED

A Workspace groups zero or more Projects and Drone profiles by string ID. The legacy default ID is exactly `tuan-workspace` (`DEFAULT_WORKSPACE_ID` in `workspace-data.ts`).

## ENT-PROJECT

Authority: OBSERVED

A Project supplies a string `name`, an optional string `workspaceId` and an ordered `missions` array of zero or more Missions. Each Project resolves to one Workspace. Its ID is not needed for this lookup.

## ENT-MISSION

Authority: OBSERVED

A Mission supplies a string `name` and optional string fields `droneId`, `vehicle` and `missionData`. The last field is JSON text for a snapshot that may also contain `droneId` and `vehicle`. Each Mission is nested under its Project. A Mission can select one Drone or have an unresolved reference.

## ENT-DRONE

Authority: OBSERVED

A selected profile supplies strings `id`, `workspaceId`, `name` and a required array `legacyLabels` of zero or more previous names. The optional string `ownerName` matters for access only. On rename, `saveDroneProfile` retains the previous nonempty name as an alias.

## REQ-SCOPE

Authority: OBSERVED

For `findDroneMissionReferences(projects, drone)` return an empty array when the selected Drone is null. Otherwise visit the supplied Projects in order. Keep only Projects whose Workspace ID exactly equals the selected Drone's `workspaceId`. A missing or null Project workspace uses the default in ENT-WORKSPACE. An empty string remains empty. Visit all Missions of each retained Project in array order.

For each match under REQ-MATCH append exactly one object `{ project: project.name, mission: mission.name }`. Retain repeated names, matching rows and original order. Return the resulting array, including an empty array if no match. Leave all inputs unchanged. Do not apply an owner filter here.

## REQ-MATCH

Authority: OBSERVED

1. Parse nonempty `missionData` as JSON. Missing, malformed or null data contributes no fields. Read only string values from the snapshot.
2. Resolve `droneId` and `vehicle` **independently**. For each, use the Mission field when present and non-null, otherwise the corresponding snapshot field. An empty direct string suppresses the snapshot field.
3. An exact ID match always counts. Any other nonempty ID rules out a match, even with a matching name. This includes stale IDs.
4. If the resolved ID is absent or empty, match a nonempty resolved `vehicle` equal to the profile name or any element of `legacyLabels`. Compare strings exactly, including case and spaces. Do not infer a match from missing names.

Source for both lookup rules: `src/features/library/workspace/resource-mission-references.ts`, functions `missionSnapshot`, `missionsInWorkspace` and `findDroneMissionReferences`. The loader in `database/store.ts` may already have filled fields before the call.

## REQ-DELETE

Authority: OBSERVED

- Opening stores a pending composite key. `LibraryResourceDeleteDialogs` shows the selection. Cancel or closing clears that key without deleting. With references, show a warning, count and each Mission with its Project. Disable Delete Drone and direct the user to change those Missions first.
- `createLibraryResourceEditorActions.deleteDrone` returns on a missing key or any references. The removal callback in `useWorkspaceResources` also rejects references and requires an eligible profile matching both the selected Workspace and Drone ID. These rejections cause no persistence or Mission changes.
- For a permitted confirmation without references, the current implementation removes only the profile matching `(workspaceId, droneId)` and attempts to save the result. `saveDroneProfiles` writes the versioned all-Workspace record under `ms-lib-drone-profiles-v2`. A failed write announces a storage error, retains the in-memory list and leaves the dialog open. Success updates the list, announces deletion and clears the pending composite key. Neither path rewrites Project or Mission data.

## DEBT-ID

Authority: UNRESOLVED

Policy resolved: on 2026-12-26, the Owner approved `(workspaceId, droneId)` as Workspace Drone profile identity in [DEC-DRONE-HOME-AND-IDENTITY](decision-per-drone-home-and-identity.md#dec-drone-home-and-identity), with requirement `REQ-DRONE-IDENTITY-SCOPE`. The choice between global uniqueness and Workspace-scoped composite identity is closed; do not ask the Owner to decide it again.

Disposition, 2026-12-27: Owner-approved identity policy remains `(workspaceId, droneId)`. T-771 deterministic synthetic implementation checks pass for both record orders, including warning selection, edit/delete isolation, stale and mismatched keys, storage failure and reload. G1 independently inspected the repaired handlers and returned only because current F004/action-census documentation was stale; corrected documentation still needs G1 approval before closing this debt. Rendered dialog behavior and Workspace-switch route-effect timing remain separate runtime gaps. Historical evidence at `9765722` found the earlier first-ID selection and ID-only removal; T-770 reproduced it with synthetic hook/storage data. This is historical failure evidence, not current behavior or evidence that real stored profiles contain a collision.

Close this implementation debt only after independent review confirms current lookup, warning, edit and delete paths use both Workspace ID and Drone ID, and duplicate-ID tests prove preservation of the other Workspace profile across reload. No migration is authorized by the decision.

## Scenarios and evidence

All examples use synthetic profiles. Cases with TEST nodes have executable checks for the indicated boundary. Browser and storage cases are manual and unverified here.

## AC-ACCESS

Authority: OBSERVED

For account Alex, allow the exact owner Alex. Reject a missing or differently cased owner, an empty account and the reserved SkyTrack identity. Only the predicate is tested. Check card, edit route and mutation separately.

## AC-SCOPE

Authority: OBSERVED

Given profile d1 in Workspace a, ignore another Workspace and a Project without Workspace. For Project P with two matching Missions named M, followed by Project Another with one M, return P/M, P/M, Another/M in order. A null selection returns no pairs. A default Workspace profile sees the Project without Workspace. Preserve inputs.

## AC-ID

Authority: OBSERVED

For d1 named North, accept snapshot d1 with no direct ID. A direct d2 rejects snapshot d1 even if the name matches. A direct d1 wins over snapshot d2. With both direct fields empty, ignore both snapshot values. With only the direct ID empty, a snapshot label North still matches.

## AC-ALIAS

Authority: OBSERVED

For North with aliases Old and First, accept First directly or Old from a snapshot without a usable ID. Reject a different case or extra space and ignore a non-string snapshot label. Malformed JSON alone yields no match but does not suppress a direct North label.

## AC-BLOCK

Authority: OBSERVED

Given the editor action a pending ID and one precomputed reference, invoking Delete makes zero removal and close calls. This checks the action independently of the finder.

The action guard is also covered with World deletion by the existing library editor test mapped in TEST-BLOCK.

## AC-DRONE-IDENTITY-SCOPE

Authority: APPROVED

Given same-ID synthetic profiles in Workspaces A and B, selection, warning, edit and delete use both fields of `(workspaceId, droneId)`. Editing or deleting A leaves B unchanged. A referenced A profile blocks deletion. A stale A action while B is active and any failed storage write leave both records intact. Store reload retains the permitted A edit or B-only remainder after A deletion. Tests exercise both input orders.

These direct hook and versioned-store assertions do not establish rendered confirmation-dialog behavior or Workspace switch route-effect timing. Keep those runtime paths distinct.

## TEST-IDENTITY

Authority: OBSERVED

Test title: `Duplicate Workspace Drone IDs stay isolated through selection and mutation`

`tests/drone-workspace-identity.test.cjs` covers composite selection and warning, reference blocking, edit and delete isolation in both record orders, pending-key mismatch, owner preservation, stale context rejection, storage failure retention and store reload. These are synthetic inputs. Independent review remains pending.

## AC-CONFIRM

Authority: OBSERVED

With a pending ID and zero references, a successful removal callback receives that ID once and clears the pending selection once.

The action and pending-ID clear are covered alongside other resource kinds by the existing library editor test mapped in TEST-CONFIRM.

## AC-REJECT

Authority: OBSERVED

With a pending ID and zero references, a callback returning false receives the ID once and does not clear the selection.

## AC-DIALOG

Authority: OBSERVED

Manual procedure: Manual gap. In an isolated test origin use disposable owned and foreign profiles. Check read-only cards and direct routes, then open Delete for a referenced owned profile and verify the alert list, disabled confirmation and unchanged data on Cancel. Reassign its Mission, reopen and simulate a rejected write. Verify warning, retained selection and unchanged profile. Retry successfully and reload. Verify only the targeted non-seed profile is gone and Mission records were untouched by deletion. Do not use live data.

## AC-COLLISION

Authority: OBSERVED

Manual procedure: Manual/system gap with a prior synthetic reproduction. Store same-ID profiles for Workspace B then A; make the A profile owned by the active user and give a Mission in A that ID. Open the deletion selection for that ID from Workspace A. At app revision `9765722`, the first-match selection resolves B, so the warning count is zero; the A deletion guard passes and persistence removes both profiles. Reload and verify both are absent. Repeat without an A Mission to confirm the same warning and removal path. This is historical implementation evidence, not the desired policy. The Owner later selected Workspace-plus-ID identity in DEC-DRONE-HOME-AND-IDENTITY on 2026-12-26. Verify warning accuracy and preservation of the unrelated profile across reload against that approved rule. The described reproduction used isolated hook logic and in-memory storage; it does not establish that real stored data contains a collision.

## Impact of allowing deletion while referenced

Trace ENT-DRONE back through ENT-MISSION and ENT-PROJECT to ENT-WORKSPACE. Review REQ-SCOPE and REQ-MATCH before trusting the warning list. Changing only the button leaves two guards in REQ-DELETE. Changing only the guards can leave stale references after reload. Decide whether affected Missions must be reassigned, retain a snapshot or lose the selection, and how old labels behave. Recheck creation, editing, save/reopen and downstream consumers before relaxing the rule. Keep REQ-ACCESS intact unless separately changed.

## Executable coverage

The linked `TEST-*` nodes map the pure finder and action/access predicates. They do not exercise rendered dialogs, browser storage or the duplicate-ID scenario; use the manual/system procedures above for those gaps.

### TEST-ACCESS

Authority: OBSERVED

Test title: `only the current non-platform owner can manage a Drone`

File: `tests/drone-mission-references.test.cjs`. Covers exact owner, reserved SkyTrack identity, case mismatch, absent owner and empty account. It tests the predicate only, not card, edit-route or persistence integration.

### TEST-SCOPE

Authority: OBSERVED

Test title: `Drone lookup preserves local order and duplicates without changing inputs`

File: `tests/drone-mission-references.test.cjs`. Covers foreign Workspace exclusion, default Workspace fallback, result ordering and multiplicity, null selection and input immutability. The foreign-Workspace assertion partially verifies `AC-DRONE-IDENTITY-WORKSPACE-REFERENCE-SCOPE`; it does not test profile lookup or mutation.

### TEST-ID

Authority: OBSERVED

Test title: `Drone IDs override labels and direct fields override snapshot fields`

File: `tests/drone-mission-references.test.cjs`. Covers snapshot IDs, direct ID precedence, stale conflicting ID rejection, empty direct fields suppressing snapshot fields, and label fallback when an ID is empty.

### TEST-ALIAS

Authority: OBSERVED

Test title: `Drone legacy labels match exactly when no usable ID exists`

File: `tests/drone-mission-references.test.cjs`. Covers current and legacy labels, exact string comparison, empty direct label precedence, malformed JSON, non-string snapshot IDs/labels and a direct label despite malformed snapshot data.

### TEST-REJECT

Authority: OBSERVED

Test title: `a rejected Drone removal leaves the pending selection intact`

File: `tests/drone-mission-references.test.cjs`. Covers a removal callback returning false; asserts one callback and no close. It does not simulate browser storage itself.

### TEST-BLOCK

Authority: OBSERVED

Test title: `blocked Drone and World deletes make no persistence or close calls`

File: `tests/library-resource-editors.test.cjs`. Covers the Drone action with a supplied reference; asserts no removal persistence and no pending-ID clear. The same case checks World deletion.

### TEST-CONFIRM

Authority: OBSERVED

Test title: `successful Drone, World, and AI model deletes clear their pending IDs`

File: `tests/library-resource-editors.test.cjs`. Covers successful Drone removal callback and one pending-ID clear, with World and AI model delete actions in the same case. It does not assert storage or reload.
