# F013 — Unbounded Home placement for 2D missions

## DEC-HOME-2D-UNBOUNDED

Authority: APPROVED

Owner's direct request on 2026-12-20; the broader 2D placement rule is recorded in [DR-052](../../../../decisions/DR-052-unbounded-2d-mission-geometry.md).

**Scope:** Home-specific acceptance is defined here. Other map placement and editing tools follow [F014](geometry-placement-2d.md). The existing 3D Home distance limit remains in force.

## REQ-HOME-2D-UNBOUNDED

Authority: APPROVED

When the Home tool is active in a `2D` mission, accept a picked surface position at any distance from the Mission origin if the converted ENU X/Y coordinates are finite. Do not apply a distance threshold. Keep the existing 2 km per-axis guard for 3D Home placement. Land placement and other map tools follow the F014 contract. Preserve existing elevation snapping, Home link clearing and persistence behavior. Do not change the mission schema or the small-area geographic coordinate conversion.

## AC-HOME-2D-UNBOUNDED

Authority: APPROVED

Manual procedure: Given a Blank space `2D` mission, when the user selects Home and clicks a valid surface point more than 2 km from Mission origin on either axis, the Home marker and mission Home coordinates update to that point. Saving and reopening retains the new Home. In a 3D mission, a Home click outside the existing 2 km per-axis range remains rejected. Land and other map-tool limits are covered by F014.

## Verification scope

- **STATIC — REQUIRED:** Run the product-contract graph check, standalone `npm run typecheck`, and focused Oxlint on the changed scene handler. The F013 links resolve, the 2D Home branch bypasses the distance guard, and 3D Home still uses it.
- **RUNTIME — REQUIRED:** In the active Mission Studio route, place Home more than 2 km from origin in a Blank space 2D mission and confirm the marker moves. Confirm an out-of-range 3D Home click stays rejected; test Land under F014.
- **SYSTEM — NOT_APPLICABLE:** This change writes the existing Home coordinates through the existing mission update path and adds no storage field, migration, network call or external side effect. Save/reopen behavior remains covered by the existing Home contract.
