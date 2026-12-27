# F010 — World Take off point becomes Mission Home

## Source

**Authority:** APPROVED by Owner's direct implementation request on 2026-12-19: the Drone's take-off point in Mission Design must match the selected World. The Owner also requires manual Home overrides and the Mission take-off altitude to remain independent.

**Precedence:** F005 World revisions remain the source for calibrated spawn coordinates and model transforms. Mission `takeoffAltM` remains a mission-specific height above the Home ground point. Existing snapshots without a World Home link remain unchanged.

## DEC-WORLD-MISSION-HOME

Authority: APPROVED

On 2026-12-19, the Owner authorized connecting a selected World revision's calibrated Take off point to Mission Design Home, and requested Orca Browser verification. Preserve manually placed Home points and Mission take-off altitude.

## ENT-WORLD-MISSION-HOME

Authority: OBSERVED

Mission `spawn` stores local ENU X/Y, while World revision `spawnM` stores model-local XYZ. Mission Design renders the selected World with its calibration transform. Mission snapshots may optionally retain the linked World ID, revision and Home ground elevation.

## REQ-WORLD-HOME-ALIGN

Authority: APPROVED

When a user selects a managed 3D World for a new or existing mission, transform that World revision's `spawnM` through the same model matrix used to render its GLB, then convert the result into the mission's ENU frame. Set Home X/Y and preserve the transformed ground elevation for the Home marker and launch connector. Keep `takeoffAltM` unchanged and apply it above Home ground. Store the World ID and revision used for this Home so Mission Design renders the same calibrated revision. Selecting a different World explicitly recalculates Home from that World's active revision. A new mission created with a World selected starts linked to that World. Manually placing Home clears the link; later World updates must not overwrite that manual point. Existing missions without a World Home link keep their saved Home coordinates.

## AC-WORLD-HOME-SELECTION

Authority: APPROVED

Manual procedure: Given a new mission or an existing mission with a World selected, when Mission Design opens or the user selects that World, the Home marker overlays the active revision's transformed Take off point. Home uses the transformed spawn elevation, the World revision used for rendering matches the saved link, and `takeoffAltM` remains unchanged. Save and reopen preserve Home, link and take-off altitude.

## AC-WORLD-HOME-MANUAL-OVERRIDE

Authority: APPROVED

Manual procedure: Given a mission linked to a World Home, when the user places Home manually, the new mission ENU point is saved and the World Home link is cleared. Saving and reopening preserves the manual Home. Updating or reselecting the same World does not move that manual point. Selecting a different World is an explicit change and links Home to the newly selected World.

## AC-WORLD-HOME-LEGACY

Authority: APPROVED

Manual procedure: Given an older saved mission without World Home metadata, when it opens with a World already selected, its Home coordinates and `takeoffAltM` remain unchanged. The user can explicitly select the World to apply its calibrated Take off point.

## Verification scope

- STATIC is required for mission snapshot validation, exact shared-transform use and type safety.
- RUNTIME is required to inspect the Home marker against the selected World GLB in Orca Browser.
- SYSTEM is required for creation, save/reopen, manual override and legacy compatibility across World, Mission and local browser persistence.
- No automated test is claimed. The Owner requested an end-to-end Orca Browser check.
