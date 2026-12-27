# F014 — Unbounded map geometry placement in 2D

## DEC-2D-GEOMETRY-UNBOUNDED

Authority: APPROVED

Owner's direct 2026-12-20 request extends the Home-only rule to other map features; see [DR-052](../../../../decisions/DR-052-unbounded-2d-mission-geometry.md).

## REQ-2D-GEOMETRY-UNBOUNDED

Authority: APPROVED

In missions with `worldType === "2D"`, Land, Route, Area, Avoid and Route waypoint coordinates have no distance threshold relative to the Mission origin. Accept valid surface picks with finite ENU X/Y during clicks, pending-point insertion, drag preview and commit, and authored waypoint movement. Do not clamp these coordinates to ±2 km. Keep the existing distance guards and clamps for all corresponding 3D operations. Preserve non-distance limits and validation, including altitude bounds, polygon validity, and mission checks. Do not change coordinate conversion, generation limits, persistence or mission schemas.

## AC-2D-GEOMETRY-UNBOUNDED

Authority: APPROVED

Manual procedure: Given a Blank space `2D` mission, when a user places Land, Route, Area or Avoid geometry, inserts a pending point, or moves a Route waypoint at a valid surface location more than 2 km from Mission origin on either axis, the corresponding marker, outline or waypoint uses the picked coordinate instead of being rejected or clamped. A 3D mission retains the existing ±2 km placement and movement bounds. Non-distance validation still applies in both world types.

## Verification scope

- **STATIC — REQUIRED:** Run the product-contract graph check, standalone `npm run typecheck`, and focused Oxlint/format checks on changed files. F014 links resolve, 2D operations bypass only the distance limit, and 3D operations remain bounded.
- **RUNTIME — REQUIRED:** In the active Mission Studio route, draw a 2D Area or Route beyond 2 km, exercise Land and Avoid placement, insert or move a waypoint beyond 2 km, and confirm comparable 3D operations remain bounded.
- **SYSTEM — NOT_APPLICABLE:** This changes only client-side coordinate guards and clamps. Existing mission fields and persistence remain unchanged.
