# Mission Studio multi-drone mission assignments

## F008

Mission designers can keep one or more Workspace Drone profiles in a mission-local fleet and assign each Route or Area to at most one member. The first member is primary. Fleet entries keep stable mission-local IDs, profile references, display snapshots, and color tokens. Adding, promoting, replacing, or removing a member follows the accepted T-013 contract; removing a member makes its blocks Unassigned. Every block exposes an Assigned drone control, and the Design sequence and map show drone name, glyph, and color. Unassigned or invalid blocks remain editable drafts but prevent Simulation.

Legacy missions without fleet or block assignment fields normalize to one stable primary entry and keep their old geometry, order, calculations, and compatibility fields. Explicit null and invalid assignments remain Unassigned. Fleet and assignment data survive undo/redo, save/reopen, clone, and Code JSON import/export. Workspace profile references use the composite identity `(workspaceId, droneId)` and remain distinct from mission-local fleet entry IDs.

Transfers and Avoid validation use each drone's ordered subsequence of Route/Area blocks. Cross-drone adjacency creates no transfer and cannot block either drone's plan. Each fleet member resolves Home from its own optional Home point, falling back to Mission Home. The existing return-home setting remains mission-wide.

Authority: APPROVED by Owner direct request on 2026-12-19 to integrate the frozen behavior contract at the workspace `specs/mission-studio-multi-drone-mission-plan.md` into this standalone app. That plan is the detailed source for compatibility and assignment semantics.

## DEC-MULTI-DRONE

Authority: APPROVED

On 2026-12-19, the Owner authorized integration of the frozen multi-drone mission plan into the standalone Mission Studio project and requested Orca Browser verification. Scope is mission-local fleet assignment and local mock playback. It does not authorize real aircraft commands, live telemetry, coordinated launches, aircraft separation/deconfliction, deployment, or changes to the Prototype Hub copy.

## ENT-MISSION-DRONE

Authority: OBSERVED

A mission drone entry has a stable mission-local ID, optional Workspace profile ID, name and airframe snapshots, and stable color token. The first fleet entry is primary. The mission's `vehicle` and `droneId` are compatibility mirrors of the primary. A Workspace profile is not deleted when removed from a mission.

Source: workspace frozen plan and current `src/domain/mission-types.ts`, inspected 2026-12-19.

## ENT-BLOCK-ASSIGNMENT

Authority: OBSERVED

Each Route or Area has an optional nullable mission-local `assignedDroneId`. Missing legacy assignment resolves to primary; explicit null or an invalid imported ID resolves to Unassigned.

Source: workspace frozen plan and current Route/Area contracts, inspected 2026-12-19.

## ENT-FLEET-SIMULATION

Authority: OBSERVED

Fleet playback contains one deterministic sub-plan per assigned drone, with drone identity on events, legs, telemetry, and terminal status. All sub-plans share one simulation clock.

Source: workspace frozen plan and current `src/features/simulation/simulation-types.ts`, inspected 2026-12-19.

## REQ-FLEET-ASSIGNMENT

Authority: APPROVED

Add, promote, replace, and remove fleet members through the normal mission commit/undo path. Add only unique Workspace profiles. Default new blocks to primary. Preserve assignments on promotion/replacement; removal turns affected assignments into Unassigned. Display identity with name, glyph, and stable color. Validate capability advisories against the assigned drone. Do not infer certification from descriptive profile components.

Source: frozen workspace plan, §Assignment semantics and §Fleet identity and interface; Owner authorization DEC-MULTI-DRONE.

## REQ-FLEET-PERSISTENCE

Authority: APPROVED

Normalize old missions to one stable legacy primary without writing storage merely on open. Preserve fleet, assignments, ordering, and color across snapshot/undo, save/reopen, clone, and Code JSON import/export. Import remaps mission-local IDs and never attaches malformed or duplicate references to an unrelated member. Mirror the primary into legacy `vehicle`/`droneId` fields on explicit save.

Source: frozen workspace plan, §Data and compatibility; Owner authorization DEC-MULTI-DRONE.

## REQ-FLEET-TRANSFER

Authority: APPROVED

Build transfer paths only between consecutive assigned blocks in each drone's ordered subsequence. Cross-drone and Unassigned adjacency creates no transfer line and no transfer Avoid error. Gate Simulation when an active block is Unassigned, has an invalid member reference or malformed geometry, or fails its own transfer/Avoid validation.

Source: frozen workspace plan, §Assignment semantics, §Assigned geometry, and §Simulation and readiness; Owner authorization DEC-MULTI-DRONE.

## REQ-FLEET-SIMULATION

Authority: APPROVED

Keep `buildSimPlan` compatible for single-drone callers and add a fleet plan for Mission Studio. Run each drone's ordered work, Home transfers, and return-home independently on one shared clock. Duration is the longest sub-plan; total distance is the sum. Track progress, position, battery estimate, and status per drone. Early finishers stay LANDED; mock failure affects only its owner while other drones continue; abort stops all. This is local mock playback, not real telemetry or flight control.

Source: frozen workspace plan, §Simulation and readiness; Owner authorization DEC-MULTI-DRONE.

## AC-FLEET-EDIT

Authority: APPROVED

Given a mission with two Workspace Drone profiles and several Route/Area blocks, when the planner adds a profile, promotes a member, reassigns a block, or removes a member, then stable IDs and unaffected assignments remain; the primary and compatibility fields agree; removed-member blocks become Unassigned; and Simulation is gated until each active block has a valid owner.

Manual procedure: In Orca Browser, add two profiles to a synthetic mission, assign nonadjacent sequence blocks to each, promote the secondary, remove a member, and inspect assignment labels, map identity, undo, and the exact-block Simulation message.

## AC-FLEET-PERSIST

Authority: APPROVED

Given a legacy single-drone mission and a multi-drone mission, when each is saved/reopened, cloned, or exported/imported through Code JSON, then legacy geometry remains unchanged and the multi-drone fleet, block assignments, colors, and order round-trip without cross-linking invalid IDs.

Manual procedure: Use synthetic records in the isolated local app origin. Inspect saved mission JSON before and after migration and explicit save; test clone and Code JSON round-trip; confirm unrelated records remain unchanged.

## AC-FLEET-TRANSFER

Authority: APPROVED

Given ordered blocks assigned A, B, A, when transfers and Avoid validation are derived, then the first and third blocks are consecutive for A; no transfer exists between A and B; and only A's own transfer can produce an Avoid error.

Manual procedure: Inspect the Design map for same-drone transfer geometry, then place an Avoid zone on a cross-drone path and confirm it does not create a transfer warning or gate either drone's plan.

## AC-FLEET-SIMULATION

Authority: APPROVED

Given a valid two-drone mission with different block subsequences and durations, when Simulation plays, then each drone follows its own sequence and Home transfers on one clock; total duration is the longest sub-plan and distance is the sum; telemetry stays scoped to each drone; and an early finisher stays LANDED while the other continues.

Manual procedure: In Orca Browser, play a synthetic mission with unequal drone workloads and inspect map markers, telemetry selection, timeline, and completion.

## AC-FLEET-FAILURE

Authority: APPROVED

Given a valid two-drone mission and a mock failure on one drone, when that failure occurs, then the affected drone reports FAILED, the other continues to a terminal state, and mission result reports completion with failures. Abort stops both.

Manual procedure: Trigger each mock failure case in Orca Browser and compare per-drone status and event logs.

## DEC-MULTI-DRONE-PREVIEW

Authority: APPROVED

On 2026-12-19, the Owner requested that Flight Preview show every assigned drone flying and that Set Home (take-off) support the fleet, then explicitly refined both requirements:
1. Per-drone Home points are supported: each fleet member may store its own optional ENU `home` (falling back to `mission.spawn`, which stays mirrored to the primary drone). Setting Home in Mission Design lets the designer select which drone's Home to place.
2. Every active drone in Preview and Simulation renders with the quadrotor drone model (and colored quad-drone billboard fallback while loading) plus its name pill in its identity color — no plain circle dots.

The 2026-12-19 request text described shared Home departures; the Owner superseded that Home scope on 2026-12-26 with `DEC-DRONE-HOME-AND-IDENTITY`. This record continues to authorize local visualization and per-drone Home placement; it does not add launch scheduling, collision spacing, live telemetry, real aircraft commands, or coordinated real launches.

## REQ-FLEET-PREVIEW

Authority: APPROVED

Flight Preview samples every assigned drone's independent mission sub-plan at the same preview time. The mini-map and Mission scene identify each active drone using its stable name and color; each route contains only that drone's assigned blocks. Every plan starts at that drone's effective Home (its explicit Home or Mission Home fallback) and climbs to the shared `takeoffAltM`. A single-drone mission continues to show one drone. A transfer/Avoid failure keeps the preview unavailable instead of displaying a partial fleet.

Source: Owner request and `DEC-MULTI-DRONE-PREVIEW`; current fleet-plan contract in `REQ-FLEET-SIMULATION`.

## REQ-FLEET-HOME-DEPARTURE

Authority: APPROVED

Mission Design keeps the Mission Home marker and shared take-off altitude. For every fleet member with an active first Route or Area block, the Design map renders an identity-colored departure connector from that drone's effective Home through the shared take-off height to that member's own first assigned block start. The safe landing and return-home behavior remains mission-wide. A single-drone mission retains its existing Home connector.

Source: Owner request and `DEC-MULTI-DRONE-PREVIEW`; per-drone Home semantics in `DEC-DRONE-HOME-AND-IDENTITY` and `REQ-DRONE-HOME-POLICY`.

## AC-FLEET-PREVIEW

Authority: APPROVED

Given a valid mission with two assigned drones and distinct Route/Area subsequences, when the designer plays Flight Preview, then two color-coded drone markers move on separate paths from their respective effective Homes and the shared take-off altitude on the shared preview clock; waypoint labels/events identify their assigned drone. At the end, each marker is at its own plan endpoint. A legacy single-drone mission still shows one marker. If any required transfer is blocked, Preview reports unavailable and does not omit that drone while animating the rest.

Manual procedure: In Orca Browser, open a disposable two-drone mission with unequal workloads and separate assignments; open Flight Preview, play/scrub, inspect both moving markers and paths at Home/take-off and at each assigned block, then inspect the legacy single-drone preview and a blocked-transfer case.

## AC-FLEET-HOME-DEPARTURE

Authority: APPROVED

Given a mission with two fleet members assigned different first Route/Area blocks, when Mission Design renders the scene, then it shows two distinct color-coded departure connectors, each starting at that drone's effective Home, sharing `takeoffAltM`, and ending at its own first block start. A single-drone mission still has one connector. Changing one drone's Home moves only that drone's departure start; no mission storage fields are added by rendering these connectors.

Manual procedure: In Orca Browser, inspect the Design map for a valid two-drone mission and a legacy single-drone mission; compare connector colors/endpoints with the assigned fleet and first sequence block, then move one drone Home in a disposable mission and confirm only that drone departure follows it.
