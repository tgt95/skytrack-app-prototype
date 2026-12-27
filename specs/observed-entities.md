# Observed entities and open scope

## ENT-WORLD

Authority: OBSERVED

A library World with a source and reconstruction references. See [source rule](observed-library.md#req-world-register).

## ENT-MODEL

Authority: OBSERVED

AI model metadata available to the Workspace library. See [source rule](observed-library.md#req-model-access).

## ENT-MAP-DATA

Authority: OBSERVED

A Workspace dataset containing imported scene feature layers. See [source rule](observed-library.md#req-map-import).

## ENT-ROUTE

Authority: OBSERVED

An ordered mission block containing authored waypoints. See [source rule](observed-planning.md#req-route-normalize).

## ENT-WAYPOINT

Authority: OBSERVED

A route or generated point with position, sequence and actions. See [source rule](observed-planning.md#req-waypoint-add).

## ENT-AREA

Authority: OBSERVED

A polygon that generates scan lanes and capture points. See [source rule](observed-planning.md#req-area-generate).

## ENT-AVOID

Authority: OBSERVED

A region used when deriving detours. See [source rule](observed-planning.md#req-avoid-generate).

## ENT-ZONE

Authority: OBSERVED

A mission region checked against geometry and placement constraints. See [source rule](observed-planning.md#req-zone-validation).

## ENT-WIND

Authority: OBSERVED

Mission wind settings and transient visualization state. See [source rule](observed-playback.md#req-wind-settings).

## ENT-REPORT

Authority: OBSERVED

Mission Insights tabs and their navigation state. See [source rule](observed-navigation.md#req-report-navigation).

## ENT-MISSION-VIEW

Authority: OBSERVED

The active app tab, stage and panel selection. See [source rule](observed-navigation.md#req-studio-stage).

## ENT-REPORT-ARTIFACT

Authority: OBSERVED

A file or capture referenced by an Insights report. See [source rule](observed-navigation.md#req-report-path).

## ENT-INCLUSION-ZONE

Authority: OBSERVED

A boundary constraining drones according to their own preflight Home. See [source rule](observed-planning.md#req-inclusion-membership).

## ENT-LANDING-POINT

Authority: OBSERVED

The return anchor or resolved landing location for a drone. See [source rule](observed-planning.md#req-landing-resolve).

## ENT-DEMO-SESSION

Authority: OBSERVED

Browser-local state controlling entry to the public demo. See [source rule](observed-library.md#req-demo-entry).

## DEBT-HOME-SCOPE

Authority: UNRESOLVED

Policy resolved: the Owner approved independent per-drone Homes with Mission Home fallback on 2026-12-26 in [DEC-DRONE-HOME-AND-IDENTITY](decision-per-drone-home-and-identity.md#dec-drone-home-and-identity). The prior Owner-choice question is closed. F011/F012 and older fleet contracts have been revised to match that decision.

Implementation compliance remains unverified. Historical source and test evidence supported independent points with shared spawn fallback, but did not establish that all preview and departure paths use each drone's effective Home. Verify default, distinct and coincident Homes through the affected domain and UI paths before closing this implementation debt.
