# Per-drone Home and Workspace Drone identity

## DEC-DRONE-HOME-AND-IDENTITY

Authority: APPROVED

On 2026-12-26, the Owner approved the proposed product policy for Mission Studio:

- Each mission drone has an independent optional Home point. When a drone has no explicit Home, its effective Home defaults to the Mission Home (`mission.spawn`). Editing one drone Home does not move another drone Home.
- A Workspace Drone profile is identified by the composite key `(workspaceId, droneId)`. Equal `droneId` values in different Workspaces identify different profiles. Mission-local fleet entry IDs remain distinct from Workspace profile identity.
- Existing primary-drone compatibility behavior remains in force: the primary Home mirrors Mission Home, and changing it clears the World Home link. Editing a secondary Home leaves the World Home link intact.

This decision resolves the product-policy questions previously recorded as DEBT-HOME-SCOPE and DEBT-ID. It authorizes the requirements and acceptance cases linked below. It does not establish that the current implementation complies, authorize an app change or data migration, or approve unrelated identity behavior.

## REQ-DRONE-HOME-POLICY

Authority: APPROVED

Resolve each mission drone's effective Home from its explicit optional Home, falling back to Mission Home when absent. Homes are independent: changing one drone's Home does not change another drone's explicit Home. The primary Home continues to mirror Mission Home and clears the World Home link when manually changed; secondary Home edits preserve the World Home link.

Source: Owner decision `DEC-DRONE-HOME-AND-IDENTITY`, 2026-12-26.

## AC-DRONE-HOME-POLICY

Authority: APPROVED

Given a two-drone mission with no explicit per-drone Homes, both effective Homes equal Mission Home. Set a distinct Home for each drone, then change only the secondary Home. Expected: the primary and secondary Homes remain independent; the secondary edit leaves the World Home link intact. Change the primary Home. Expected: Mission Home mirrors the primary point and the World Home link clears. Save/reopen or round-trip Code JSON and confirm the explicit per-drone Homes persist. The linked World revision is unchanged.

Manual procedure: Use a disposable mission linked to a World. Inspect effective Homes before edits, set distinct Homes for two mission drones, change secondary then primary Home, and save/reopen or round-trip Code JSON.

## REQ-DRONE-IDENTITY-SCOPE

Authority: APPROVED

Resolve Workspace Drone profile references, lookups, and mutations by the pair `(workspaceId, droneId)`. A profile with the same `droneId` in another Workspace is a separate profile and must not be selected, warned about, edited, or removed as a match for the active Workspace's profile. Mission-local fleet entry IDs are separate keys and must not be substituted for the Workspace profile pair.

Source: Owner decision `DEC-DRONE-HOME-AND-IDENTITY`, 2026-12-26.

## AC-DRONE-IDENTITY-SCOPE

Authority: APPROVED

Given two synthetic Workspace Drone profiles with the same `droneId` in different Workspaces, when a user looks up or mutates the profile in one Workspace, then only the profile matching both the selected `workspaceId` and `droneId` is addressed; the other profile remains unchanged across save and reload.

Verification: `tests/drone-workspace-identity.test.cjs` exercises both profile orders. It checks composite-key warning selection, referenced-delete blocking, permitted edit/delete, pending-key mismatch, preserved owner, stale Workspace rejection, failed storage writes and store reload. The test uses synthetic profiles and the versioned local Drone store. It does not establish browser dialog rendering or route-effect timing; keep those as separate runtime checks.

Manual procedure: In disposable local data, open an owned same-ID profile from each Workspace, switch Workspace while an editor or delete dialog is pending, and confirm stale actions fail safely. Inspect the dialog warning and reload both profiles.

## AC-DRONE-IDENTITY-WORKSPACE-REFERENCE-SCOPE

Authority: APPROVED

Given project records with the same Drone ID in two Workspaces, looking up Drone mission references for one selected Workspace returns only that Workspace's matching project references, preserving source order and multiplicity. This case covers Workspace filtering of project references only. It does not verify composite-key profile lookup, editing, deletion, or end-to-end ID collision isolation.

Manual procedure: Use disposable project records with the same Drone ID under two Workspace IDs. Call the project-reference finder once for each Workspace and compare the returned project references with the selected Workspace.
