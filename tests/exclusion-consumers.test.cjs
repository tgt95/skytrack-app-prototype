const test = require("node:test");
const assert = require("node:assert/strict");

const { emptyMission } = require("../src/domain/mission-model.ts");
const { avoidBaseM, avoidTopM, detourAroundAvoid, withAvoidDetours } = require("../src/domain/avoid-detour.ts");
const { validateZoneRules } = require("../src/domain/mission-zone-validation.ts");
const { computeDerivedTransfers, planTransferLeg } = require("../src/domain/transfer-planner.ts");
const { buildSimPlan, buildFleetSimPlan } = require("../src/features/simulation/simulation-plan.ts");
const { smoothAndRetime } = require("../src/features/simulation/simulation-curve.ts");
const {
  placedExclusionPoint,
  placedExclusionSegment,
  placementInputKey,
} = require("../src/domain/exclusion-placement-record.ts");
const { validateExclusionSolidMesh } = require("../src/domain/exclusion-solid-query.ts");
const { missionPointToSurfaceEnu } = require("../src/domain/exclusion-coordinate-frame.ts");

const SOURCE = {
  worldId: "world-s4",
  revisionId: "1",
  assetId: "asset-s4",
  transformKey: "calib-s4",
};

const p3 = (x, y, z) => ({ x, y, z });

function makeBoxMesh(minX, minY, minZ, maxX, maxY, maxZ) {
  return {
    frame: "MISSION_ENU_METERS",
    vertices: [
      p3(minX, minY, minZ),
      p3(maxX, minY, minZ),
      p3(maxX, maxY, minZ),
      p3(minX, maxY, minZ),
      p3(minX, minY, maxZ),
      p3(maxX, minY, maxZ),
      p3(maxX, maxY, maxZ),
      p3(minX, maxY, maxZ),
    ],
    // Outward CCW winding
    indices: [
      0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
    ],
  };
}

/**
 * Watertight stepped L-prism over x ∈ [0, 2], y ∈ [0, 1]:
 *   - Left column:  x ∈ [0, 1], y ∈ [0, 1], z ∈ [0, 2]
 *   - Right column: x ∈ [1, 2], y ∈ [0, 1], z ∈ [1, 2]
 *   - Open step void beneath right column: x ∈ [1, 2], y ∈ [0, 1], z ∈ [0, 1]
 */
function makeSteppedRoadMesh() {
  const vertices = [
    // 2D L-shape in (x, z) extruded along y from 0 to 1
    // Front face (y = 0), CCW looking from -y? Wait: in RH (x right, y in, z up):
    // Outward normal for y = 0 is (0, -1, 0), so CCW from -y means (x0,z0)->(x1,z0)->(x1,z1)->...
    // Vertices 0..5 at y = 0:
    p3(0, 0, 0), // 0
    p3(1, 0, 0), // 1
    p3(1, 0, 1), // 2
    p3(2, 0, 1), // 3
    p3(2, 0, 2), // 4
    p3(0, 0, 2), // 5
    // Vertices 6..11 at y = 1:
    p3(0, 1, 0), // 6
    p3(1, 1, 0), // 7
    p3(1, 1, 1), // 8
    p3(2, 1, 1), // 9
    p3(2, 1, 2), // 10
    p3(0, 1, 2), // 11
  ];
  const indices = [
    // Front cap (y = 0, normal -Y): triangulate L-polygon (0,1,2,5) and (2,3,4,5)
    0, 1, 2, 0, 2, 5, 2, 3, 4, 2, 4, 5,
    // Back cap (y = 1, normal +Y): reversed winding
    6, 8, 7, 6, 11, 8, 8, 10, 9, 8, 11, 10,
  ];
  // Side quads around perimeter i -> next = (i+1)%6
  // Front edge (i -> next) goes CCW viewed from -Y, so outward quad is (i, i+6, next+6, next)
  for (let i = 0; i < 6; i += 1) {
    const next = (i + 1) % 6;
    indices.push(i, i + 6, next + 6, i, next + 6, next);
  }
  const mesh = { frame: "MISSION_ENU_METERS", vertices, indices };
  const check = validateExclusionSolidMesh(mesh);
  assert.equal(check.ok, true, JSON.stringify(check));
  return mesh;
}

function makePlacedZone({
  id = "placed-1",
  label = "Placed Exclusion",
  mode = "surface",
  minimumGapM = mode === "offset" ? 2 : 0,
  points = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ],
  mesh,
  bottomZ,
  topZ,
  heightM = topZ - bottomZ,
  baseAltM = 0,
  clearanceM = 2,
  source = SOURCE,
  anchorZ = bottomZ,
  resolve = true,
}) {
  const anchors = points.map((pt, index) => ({
    frame: "MISSION_ENU_METERS",
    identity: { ...source },
    primitiveId: "road",
    triangleIndex: index,
    position: p3(pt.x, pt.y, anchorZ),
    normal: p3(0, 0, 1),
    barycentric: [1, 0, 0],
    distanceM: 1,
    side: "front",
  }));
  const zone = {
    id,
    label,
    zoneKind: "exclusion",
    shape: "polygon",
    points,
    heightM,
    baseAltM,
    clearanceM,
  };
  const recipe = {
    version: 1,
    mode,
    minimumGapM,
    source: { ...source },
    anchors,
  };
  zone.placement = resolve
    ? {
        ...recipe,
        resolved: {
          key: placementInputKey(zone, recipe),
          mesh,
          bottomZ,
          topZ,
        },
      }
    : recipe;
  return zone;
}

function makeLegacyZone({
  id = "legacy-1",
  label = "Legacy Exclusion",
  points = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ],
  baseAltM = 0,
  heightM = 15,
  clearanceM = 2,
}) {
  return {
    id,
    label,
    zoneKind: "exclusion",
    shape: "polygon",
    points,
    baseAltM,
    heightM,
    clearanceM,
  };
}

function makeMission({ avoids = [], waypoints = [], routes, worldId = SOURCE.worldId }) {
  const base = emptyMission();
  const routeList = routes ?? [{ id: "route-1", label: "Route 1", targetSpeedMS: 8, assignedDroneId: "drone-1" }];
  return {
    ...base,
    worldId,
    origin: { lng: 0, lat: 0 },
    drones: [
      {
        id: "drone-1",
        name: "Drone 1",
        colorToken: "blue",
        vehicleId: base.vehicleId,
        targetSpeedMS: 8,
        home: { x: -20, y: 5 },
      },
    ],
    routes: routeList,
    avoids,
    waypoints: waypoints.map((wp, idx) => ({
      id: wp.id ?? `wp-${idx + 1}`,
      seq: idx + 1,
      x: wp.x,
      y: wp.y,
      z: wp.z,
      actions: [],
      routeId: wp.routeId ?? "route-1",
    })),
    missionOrder: routeList.map((r) => ({ type: "route", id: r.id })),
  };
}

function makeTwoRouteTransferMission({ avoids = [], from, to, worldId = SOURCE.worldId }) {
  return makeMission({
    worldId,
    avoids,
    routes: [
      { id: "route-1", label: "Route 1", targetSpeedMS: 8, assignedDroneId: "drone-1" },
      { id: "route-2", label: "Route 2", targetSpeedMS: 8, assignedDroneId: "drone-1" },
    ],
    waypoints: [
      { id: "wp-1", x: from.x - 5, y: from.y, z: from.z, routeId: "route-1" },
      { id: "wp-2", x: from.x, y: from.y, z: from.z, routeId: "route-1" },
      { id: "wp-3", x: to.x, y: to.y, z: to.z, routeId: "route-2" },
      { id: "wp-4", x: to.x + 5, y: to.y, z: to.z, routeId: "route-2" },
    ],
  });
}

test("new Exclusion draft Take-off gates ignore unrelated existing zones and still reject the candidate itself", () => {
  const {
    exclusionDraftTakeoffMessage,
    nonPlacedExclusionDraftTakeoffMessage,
  } = require("../src/features/studio/exclusion-draft-takeoff.ts");
  const existing = makeLegacyZone({
    id: "old-home-zone",
    points: [
      { x: -22, y: 3 },
      { x: -18, y: 3 },
      { x: -18, y: 7 },
      { x: -22, y: 7 },
    ],
  });
  const mission = makeMission({ avoids: [existing] });
  const farPoints = [
    { x: 100, y: 100 },
    { x: 110, y: 100 },
    { x: 110, y: 110 },
    { x: 100, y: 110 },
  ];
  const nearPoints = [
    { x: -22, y: 3 },
    { x: -18, y: 3 },
    { x: -18, y: 7 },
    { x: -22, y: 7 },
  ];
  const makeDraft = (points) => {
    const zone = makePlacedZone({
      id: "draft-candidate",
      points,
      mode: "surface",
      mesh: makeBoxMesh(points[0].x, points[0].y, 0, points[1].x, points[2].y, 10),
      bottomZ: 0,
      topZ: 10,
      heightM: 10,
      anchorZ: 0,
    });
    return {
      mode: "surface",
      minimumGapM: 0,
      source: SOURCE,
      anchors: zone.placement.anchors,
      resolved: zone.placement.resolved,
    };
  };
  const farDraft = makeDraft(farPoints);
  const nearDraft = makeDraft(nearPoints);
  assert.equal(exclusionDraftTakeoffMessage(mission, farPoints, 10, farDraft, 2), null);
  assert.match(exclusionDraftTakeoffMessage(mission, nearPoints, 10, nearDraft, 2), /overlaps Take-off/);

  const nonPlaced = (points) =>
    nonPlacedExclusionDraftTakeoffMessage(mission, {
      points,
      shape: "polygon",
      cursor: null,
      heightM: 10,
      clearanceM: 2,
      baseAltM: 0,
    });
  assert.equal(nonPlaced(farPoints), null);
  assert.match(nonPlaced(nearPoints), /overlaps Take-off/);
});

test("placed height/base edits ignore an unrelated existing Exclusion conflict at Take-off", async () => {
  const {
    commitPlacedAvoidHeight,
    commitPlacedAvoidBase,
  } = require("../src/features/studio/use-placed-avoid-height.ts");
  const existing = makeLegacyZone({
    id: "old-home-zone",
    points: [
      { x: -22, y: 3 },
      { x: -18, y: 3 },
      { x: -18, y: 7 },
      { x: -22, y: 7 },
    ],
  });
  const farPoints = [
    { x: 100, y: 100 },
    { x: 110, y: 100 },
    { x: 110, y: 110 },
    { x: 100, y: 110 },
  ];
  const heightZone = makePlacedZone({
    id: "height-far",
    points: farPoints,
    mode: "surface",
    mesh: makeBoxMesh(100, 100, 2, 110, 110, 12),
    bottomZ: 2,
    topZ: 12,
    heightM: 10,
    anchorZ: 2,
  });
  const baseZone = makePlacedZone({
    id: "base-far",
    points: farPoints,
    mode: "offset",
    minimumGapM: 0,
    mesh: makeBoxMesh(100, 100, 2, 110, 110, 12),
    bottomZ: 2,
    topZ: 12,
    heightM: 10,
    baseAltM: 2,
    anchorZ: 2,
  });
  const mission = makeMission({ avoids: [existing, heightZone, baseZone] });
  const resolver = {
    isWorldActive: true,
    workerStatus: "ready",
    worldIdentity: SOURCE,
    resolvePlacement: async (request) => {
      const bottomZ = request.anchors[0].position.z;
      const topZ = bottomZ + request.heightM;
      return {
        ok: true,
        source: SOURCE,
        mesh: makeBoxMesh(100, 100, bottomZ, 110, 110, topZ),
        bottomZ,
        topZ,
      };
    },
  };
  const updates = [];
  const selections = [];
  const commands = { updateMissionFromPanel: (...args) => updates.push(args) };
  const ui = { say() {}, setSelection: (selection) => selections.push(selection) };

  assert.equal(
    await commitPlacedAvoidHeight({ mission, resolver, commands, ui, id: heightZone.id, heightM: 12 }),
    true,
  );
  assert.equal(updates.length, 1);
  assert.equal(selections.length, 1);
  assert.equal(
    updates[0][0].avoids.find((zone) => zone.id === existing.id),
    existing,
  );

  updates.length = 0;
  selections.length = 0;
  assert.equal(await commitPlacedAvoidBase({ mission, resolver, commands, ui, id: baseZone.id, bottomZ: 4 }), true);
  assert.equal(updates.length, 1);
  assert.equal(selections.length, 1);
  assert.equal(
    updates[0][0].avoids.find((zone) => zone.id === existing.id),
    existing,
  );
});

test("1. route below overhang / void (outside resolved Snap volume) passes all consumers", () => {
  const overhang = makePlacedZone({
    id: "overhang",
    mode: "surface",
    mesh: makeBoxMesh(0, 0, 10, 10, 10, 20),
    bottomZ: 10,
    topZ: 20,
    heightM: 10,
    baseAltM: 0, // legacy scalar prism would falsely claim z ∈ [0, 12]
    clearanceM: 2,
  });

  const mission = makeMission({
    avoids: [overhang],
    waypoints: [
      { id: "wp-a", x: -5, y: 5, z: 3 },
      { id: "wp-b", x: 15, y: 5, z: 3 },
    ],
  });

  assert.deepEqual(validateZoneRules(mission), []);
  assert.equal(detourAroundAvoid(p3(-5, 5, 3), p3(15, 5, 3), overhang, [], mission), null);
  const detoured = withAvoidDetours(mission);
  assert.equal(detoured.waypoints.filter((w) => w.generatedByAvoid).length, 0);

  const transferMission = makeTwoRouteTransferMission({
    avoids: [overhang],
    from: p3(-5, 5, 3),
    to: p3(15, 5, 3),
  });
  const transfers = computeDerivedTransfers(transferMission);
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0].hasDetour, false);
  assert.equal(transfers[0].blockedByAvoidId, undefined);
  assert.equal(transfers[0].points.length, 2);
});

test("2. crossing resolved Snap/Offset volume (including thin segment with endpoints outside) is caught", () => {
  for (const mode of ["surface", "offset"]) {
    // Thin wall inside the larger 10x10 footprint
    const wall = makePlacedZone({
      id: `wall-${mode}`,
      mode,
      minimumGapM: mode === "offset" ? 2 : 0,
      mesh: makeBoxMesh(4.8, 0, 0, 5.2, 10, 10),
      bottomZ: 0,
      topZ: 10,
      heightM: 10,
      clearanceM: 0,
    });

    // Crossing leg with both endpoints outside the wall and footprint
    const mission = makeMission({
      avoids: [wall],
      waypoints: [
        { id: "wp-a", x: -5, y: 5, z: 5 },
        { id: "wp-b", x: 15, y: 5, z: 5 },
      ],
    });
    const issues = validateZoneRules(mission);
    assert.equal(
      issues.some((i) => i.id === `avoid-x-${wall.id}` && i.level === "error"),
      true,
    );

    const detoured = withAvoidDetours(mission);
    const detourWps = detoured.waypoints.filter((w) => w.generatedByAvoid === wall.id);
    assert.equal(detourWps.length, 2, `expected detour around ${mode} wall`);
    // Every emitted detour corner and all 3 detour legs must be clear of the resolved solid
    for (const wp of detourWps) {
      const ptCheck = placedExclusionPoint(detoured, wall, p3(wp.x, wp.y, wp.z), { clearanceM: 0 });
      assert.equal(ptCheck.ok, true);
      assert.equal(ptCheck.inside, false);
    }
    for (let i = 1; i < detoured.waypoints.length; i += 1) {
      const prev = detoured.waypoints[i - 1];
      const curr = detoured.waypoints[i];
      const legCheck = placedExclusionSegment(detoured, wall, p3(prev.x, prev.y, prev.z), p3(curr.x, curr.y, curr.z), {
        clearanceM: 0,
      });
      assert.equal(legCheck.ok, true);
      assert.equal(legCheck.intersects, false);
    }
    // validateZoneRules intentionally validates authored waypoints/legs (ignoring generatedByAvoid)
    assert.equal(
      validateZoneRules(detoured).some((i) => i.id === `avoid-x-${wall.id}` && i.level === "error"),
      true,
    );
    const transfer = computeDerivedTransfers(
      makeTwoRouteTransferMission({ avoids: [wall], from: p3(-5, 5, 5), to: p3(15, 5, 5) }),
    )[0];
    assert.equal(transfer.hasDetour, true);
    assert.equal(transfer.blockedByAvoidId, undefined);
    assert.equal(transfer.points.length, 4);

    // Leg inside 2D footprint but completely avoiding the thin 3D wall at x ∈ [4.8, 5.2] -> CLEAR!
    const clearInsideFootprint = makeMission({
      avoids: [wall],
      waypoints: [
        { id: "wp-a", x: 1, y: -5, z: 5 },
        { id: "wp-b", x: 1, y: 15, z: 5 },
      ],
    });
    assert.deepEqual(validateZoneRules(clearInsideFootprint), []);
    assert.equal(withAvoidDetours(clearInsideFootprint).waypoints.filter((w) => w.generatedByAvoid).length, 0);

    // Waypoint strictly inside thin wall -> avoid-inside error, no avoid-x, transfer blocked
    const insideMission = makeMission({
      avoids: [wall],
      waypoints: [
        { id: "wp-in", x: 5, y: 5, z: 5 },
        { id: "wp-out", x: 15, y: 5, z: 5 },
      ],
    });
    const insideIssues = validateZoneRules(insideMission);
    assert.equal(
      insideIssues.some((i) => i.id === `avoid-inside-${wall.id}-wp-in`),
      true,
    );
    assert.equal(
      insideIssues.some((i) => i.id === `avoid-x-${wall.id}`),
      false,
    );
    assert.equal(withAvoidDetours(insideMission).waypoints.filter((w) => w.generatedByAvoid).length, 0);
    const blockedTransfer = computeDerivedTransfers(
      makeTwoRouteTransferMission({ avoids: [wall], from: p3(5, 5, 5), to: p3(15, 5, 5) }),
    )[0];
    assert.equal(blockedTransfer.blockedByAvoidId, wall.id);
    assert.deepEqual(blockedTransfer.points, []);
  }
});

test("3. route above resolved volume + clearance is allowed; route inside clearance band is caught", () => {
  const zone = makePlacedZone({
    id: "clearance-box",
    mesh: makeBoxMesh(0, 0, 0, 10, 10, 10),
    bottomZ: 0,
    topZ: 10,
    heightM: 10,
    clearanceM: 2,
  });

  // Strictly above topZ + clearanceM = 12
  const above = makeMission({
    avoids: [zone],
    waypoints: [
      { id: "wp-a", x: -5, y: 5, z: 12.5 },
      { id: "wp-b", x: 15, y: 5, z: 12.5 },
    ],
  });
  assert.deepEqual(validateZoneRules(above), []);
  assert.equal(withAvoidDetours(above).waypoints.filter((w) => w.generatedByAvoid).length, 0);
  const aboveTransfer = computeDerivedTransfers(
    makeTwoRouteTransferMission({ avoids: [zone], from: p3(-5, 5, 12.5), to: p3(15, 5, 12.5) }),
  )[0];
  assert.equal(aboveTransfer.hasDetour, false);
  assert.equal(aboveTransfer.blockedByAvoidId, undefined);

  // Inside clearance band (z = 11.2 ∈ (10, 12])
  const inClearance = makeMission({
    avoids: [zone],
    waypoints: [
      { id: "wp-a", x: -5, y: 5, z: 11.2 },
      { id: "wp-b", x: 15, y: 5, z: 11.2 },
    ],
  });
  assert.equal(
    validateZoneRules(inClearance).some((i) => i.id === `avoid-x-${zone.id}` && i.level === "error"),
    true,
  );
  assert.equal(withAvoidDetours(inClearance).waypoints.filter((w) => w.generatedByAvoid).length, 2);
  const bandTransfer = computeDerivedTransfers(
    makeTwoRouteTransferMission({ avoids: [zone], from: p3(-5, 5, 11.2), to: p3(15, 5, 11.2) }),
  )[0];
  assert.equal(bandTransfer.hasDetour, true);
});

test("4. multiple Exclusion zones (placed + legacy) reject colliding detour corners and middle legs", () => {
  const placedA = makePlacedZone({
    id: "placed-a",
    mesh: makeBoxMesh(0, 0, 0, 10, 10, 10),
    bottomZ: 0,
    topZ: 10,
    clearanceM: 0,
  });
  // Thin legacy wall crossing ONLY the middle North detour leg v1 -> v2 (corners (-2,12) and (12,12) stay outside)
  const northLegacyWall = makeLegacyZone({
    id: "north-wall",
    points: [
      { x: 4, y: 10.5 },
      { x: 6, y: 10.5 },
      { x: 6, y: 20 },
      { x: 4, y: 20 },
    ],
    baseAltM: 0,
    heightM: 15,
    clearanceM: 2,
  });
  const southPlacedWall = makePlacedZone({
    id: "south-wall",
    points: [
      { x: 4, y: -20 },
      { x: 6, y: -20 },
      { x: 6, y: -0.5 },
      { x: 4, y: -0.5 },
    ],
    mesh: makeBoxMesh(4, -20, 0, 6, -0.5, 10),
    bottomZ: 0,
    topZ: 10,
    clearanceM: 0,
  });

  // Only North blocked -> picks South side!
  const missionOneSide = makeMission({ avoids: [placedA, northLegacyWall] });
  const southDetour = detourAroundAvoid(p3(-5, 5, 5), p3(15, 5, 5), placedA, [northLegacyWall], missionOneSide);
  assert.ok(southDetour);
  assert.equal(southDetour.length, 2);
  assert.ok(southDetour[0].y < 0 && southDetour[1].y < 0, "must choose South side to avoid North middle-leg wall");

  // Both North (legacy) and South (placed) middle legs blocked -> returns null / blocked, never collides!
  const missionBothSides = makeMission({
    avoids: [placedA, northLegacyWall, southPlacedWall],
    waypoints: [
      { id: "wp-a", x: -5, y: 5, z: 5 },
      { id: "wp-b", x: 15, y: 5, z: 5 },
    ],
  });
  assert.equal(
    detourAroundAvoid(p3(-5, 5, 5), p3(15, 5, 5), placedA, [northLegacyWall, southPlacedWall], missionBothSides),
    null,
  );
  assert.equal(withAvoidDetours(missionBothSides).waypoints.filter((w) => w.generatedByAvoid).length, 0);
  const blockedTransfer = computeDerivedTransfers(
    makeTwoRouteTransferMission({
      avoids: [placedA, northLegacyWall, southPlacedWall],
      from: p3(-5, 5, 5),
      to: p3(15, 5, 5),
    }),
  )[0];
  assert.equal(blockedTransfer.blockedByAvoidId, placedA.id);
  assert.deepEqual(blockedTransfer.points, []);

  // Primary legacy zone with placed zone blocking North middle leg -> selects South side!
  const legacyA = makeLegacyZone({ id: "legacy-a", clearanceM: 0, heightM: 10 });
  const northPlacedWall = makePlacedZone({
    id: "north-placed",
    points: [
      { x: 4, y: 10.5 },
      { x: 6, y: 10.5 },
      { x: 6, y: 20 },
      { x: 4, y: 20 },
    ],
    mesh: makeBoxMesh(4, 10.5, 0, 6, 20, 10),
    bottomZ: 0,
    topZ: 10,
    clearanceM: 0,
  });
  const mixMission = makeMission({ avoids: [legacyA, northPlacedWall] });
  const mixDetour = detourAroundAvoid(p3(-5, 5, 5), p3(15, 5, 5), legacyA, [northPlacedWall], mixMission);
  assert.ok(mixDetour);
  assert.ok(mixDetour[0].y < 0 && mixDetour[1].y < 0, "legacy detour must avoid placed North middle-leg wall");

  // Stale priorDetours altitudeOverrideM that drops a corner into a placed zone is rejected
  const overhangZone = makePlacedZone({
    id: "overhang-override",
    mesh: makeBoxMesh(0, 0, 10, 10, 10, 20),
    bottomZ: 10,
    topZ: 20,
    clearanceM: 0,
  });
  const floorWall = makePlacedZone({
    id: "floor-wall",
    points: [
      { x: -4, y: -4 },
      { x: 14, y: -4 },
      { x: 14, y: 14 },
      { x: -4, y: 14 },
    ],
    mesh: makeBoxMesh(-4, -4, 0, 14, 14, 5),
    bottomZ: 0,
    topZ: 5,
    clearanceM: 0,
  });
  const overrideMission = makeMission({
    avoids: [overhangZone, floorWall],
    waypoints: [
      { id: "wp-a", x: -5, y: 5, z: 15 },
      { id: "wp-b", x: 15, y: 5, z: 15 },
    ],
  });
  const badPrior = [
    {
      id: "old-d1",
      seq: 2,
      x: -2,
      y: 12,
      z: 2,
      altitudeOverrideM: 2, // drops into floorWall!
      actions: [],
      generatedByAvoid: overhangZone.id,
      routeId: "route-1",
    },
    {
      id: "old-d2",
      seq: 3,
      x: 12,
      y: 12,
      z: 2,
      altitudeOverrideM: 2,
      actions: [],
      generatedByAvoid: overhangZone.id,
      routeId: "route-1",
    },
    {
      id: "old-d3",
      seq: 4,
      x: -2,
      y: -2,
      z: 2,
      altitudeOverrideM: 2,
      actions: [],
      generatedByAvoid: overhangZone.id,
      routeId: "route-1",
    },
    {
      id: "old-d4",
      seq: 5,
      x: 12,
      y: -2,
      z: 2,
      altitudeOverrideM: 2,
      actions: [],
      generatedByAvoid: overhangZone.id,
      routeId: "route-1",
    },
  ];
  const withBadOverride = withAvoidDetours(overrideMission, badPrior);
  assert.equal(withBadOverride.waypoints.filter((w) => w.generatedByAvoid).length, 0);
});

test("5. unready/stale/unresolved/malformed placed zones fail closed with no scalar fallback", () => {
  const validMesh = makeBoxMesh(0, 0, 0, 10, 10, 10);

  const unresolved = makePlacedZone({
    id: "unresolved",
    mesh: validMesh,
    bottomZ: 0,
    topZ: 10,
    heightM: 50,
    baseAltM: 0,
    resolve: false,
  });

  const staleKey = makePlacedZone({
    id: "stale-key",
    mesh: validMesh,
    bottomZ: 0,
    topZ: 10,
    heightM: 50,
  });
  staleKey.placement = { ...staleKey.placement, resolved: { ...staleKey.placement.resolved, key: "stale-key-value" } };

  const staleWorld = makePlacedZone({
    id: "stale-world",
    mesh: validMesh,
    bottomZ: 0,
    topZ: 10,
    heightM: 50,
    source: { ...SOURCE, worldId: "other-world" },
  });

  const malformed = makePlacedZone({
    id: "malformed",
    mesh: validMesh,
    bottomZ: 0,
    topZ: 10,
    heightM: 50,
  });
  malformed.placement = { ...malformed.placement, version: 99 };

  for (const [zone, expectedCode] of [
    [unresolved, "UNRESOLVED_PLACEMENT"],
    [staleKey, "STALE_RESOLUTION"],
    [staleWorld, "STALE_WORLD"],
    [malformed, "INVALID_PLACEMENT"],
  ]) {
    const mission = makeMission({
      avoids: [zone],
      waypoints: [
        { id: "wp-a", x: -5, y: 5, z: 5 },
        { id: "wp-b", x: 15, y: 5, z: 5 },
      ],
    });
    const issues = validateZoneRules(mission);
    const err = issues.find((i) => i.level === "error" && i.target?.kind === "avoid" && i.target?.id === zone.id);
    assert.ok(err, `${zone.id} must emit blocking error targeting avoid`);
    assert.match(err.message, new RegExp(expectedCode));
    assert.equal(
      issues.some((i) => i.id === `avoid-x-${zone.id}`),
      false,
      "must not fall back to scalar prism check",
    );

    assert.equal(detourAroundAvoid(p3(-5, 5, 5), p3(15, 5, 5), zone, [], mission), null);
    assert.equal(
      withAvoidDetours(mission).waypoints.filter((w) => w.generatedByAvoid).length,
      0,
      `${zone.id} must not invent a scalar-prism detour`,
    );

    const transfer = computeDerivedTransfers(
      makeTwoRouteTransferMission({ avoids: [zone], from: p3(-5, 5, 5), to: p3(15, 5, 5) }),
    )[0];
    assert.equal(transfer.blockedByAvoidId, zone.id);
    assert.deepEqual(transfer.points, []);
    assert.match(transfer.errorMessage, new RegExp(expectedCode));
  }

  // Omitting mission context on a READY placed zone must still fail closed (no scalar fallback)
  const readyZone = makePlacedZone({ id: "ready-no-ctx", mesh: validMesh, bottomZ: 0, topZ: 10, clearanceM: 0 });
  assert.equal(detourAroundAvoid(p3(-5, 5, 5), p3(15, 5, 5), readyZone, []), null);
  const noCtxLeg = planTransferLeg(p3(-5, 5, 5), p3(15, 5, 5), [readyZone]);
  assert.equal(noCtxLeg.blockedByAvoidId, readyZone.id);
  assert.deepEqual(noCtxLeg.points, []);
});

test("6. stepped road placed Exclusion zone allows step void (1.5,0.5,0.5) and catches solid steps", () => {
  const stepped = makePlacedZone({
    id: "stepped-road",
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 0, y: 1 },
    ],
    mesh: makeSteppedRoadMesh(),
    bottomZ: 0,
    topZ: 2,
    heightM: 2,
    baseAltM: 0, // naive scalar prism would block the step void!
    clearanceM: 0,
  });

  // Through step void passing (1.5, 0.5, 0.5) -> ALLOWED
  const voidMission = makeMission({
    avoids: [stepped],
    waypoints: [
      { id: "wp-a", x: 1.5, y: -2, z: 0.5 },
      { id: "wp-b", x: 1.5, y: 3, z: 0.5 },
    ],
  });
  assert.deepEqual(validateZoneRules(voidMission), []);
  assert.equal(withAvoidDetours(voidMission).waypoints.filter((w) => w.generatedByAvoid).length, 0);
  const voidTransfer = computeDerivedTransfers(
    makeTwoRouteTransferMission({ avoids: [stepped], from: p3(1.5, -2, 0.5), to: p3(1.5, 3, 0.5) }),
  )[0];
  assert.equal(voidTransfer.hasDetour, false);
  assert.equal(voidTransfer.blockedByAvoidId, undefined);

  // Through lower solid step passing (0.5, 0.5, 0.5) -> CAUGHT
  const lowerMission = makeMission({
    avoids: [stepped],
    waypoints: [
      { id: "wp-a", x: 0.5, y: -2, z: 0.5 },
      { id: "wp-b", x: 0.5, y: 3, z: 0.5 },
    ],
  });
  assert.equal(
    validateZoneRules(lowerMission).some((i) => i.id === `avoid-x-${stepped.id}` && i.level === "error"),
    true,
  );
  const lowerTransfer = computeDerivedTransfers(
    makeTwoRouteTransferMission({ avoids: [stepped], from: p3(0.5, -2, 0.5), to: p3(0.5, 3, 0.5) }),
  )[0];
  assert.equal(lowerTransfer.hasDetour, true);

  // Through upper solid step passing (1.5, 0.5, 1.5) -> CAUGHT
  const upperMission = makeMission({
    avoids: [stepped],
    waypoints: [
      { id: "wp-a", x: 1.5, y: -2, z: 1.5 },
      { id: "wp-b", x: 1.5, y: 3, z: 1.5 },
    ],
  });
  assert.equal(
    validateZoneRules(upperMission).some((i) => i.id === `avoid-x-${stepped.id}` && i.level === "error"),
    true,
  );
  const upperTransfer = computeDerivedTransfers(
    makeTwoRouteTransferMission({ avoids: [stepped], from: p3(1.5, -2, 1.5), to: p3(1.5, 3, 1.5) }),
  )[0];
  assert.equal(upperTransfer.hasDetour, true);
});

test("7. legacy Exclusion zone without placement keeps exact existing behavior", () => {
  const legacy = makeLegacyZone({ id: "legacy", baseAltM: 5, heightM: 10, clearanceM: 2 });
  assert.equal(avoidBaseM(legacy), 5);
  assert.equal(avoidTopM(legacy), 17);

  // Below baseAltM -> allowed
  const below = makeMission({
    avoids: [legacy],
    waypoints: [
      { id: "wp-a", x: -5, y: 5, z: 4 },
      { id: "wp-b", x: 15, y: 5, z: 4 },
    ],
  });
  assert.deepEqual(validateZoneRules(below), []);
  assert.equal(withAvoidDetours(below).waypoints.filter((w) => w.generatedByAvoid).length, 0);

  // Above top -> allowed
  const above = makeMission({
    avoids: [legacy],
    waypoints: [
      { id: "wp-a", x: -5, y: 5, z: 18 },
      { id: "wp-b", x: 15, y: 5, z: 18 },
    ],
  });
  assert.ok(validateZoneRules(above).some((issue) => issue.id === "avoid-return-legacy-drone-1"));
  assert.equal(withAvoidDetours(above).waypoints.filter((w) => w.generatedByAvoid).length, 0);

  // Crossing inside [5, 17] -> avoid-x error + MARGIN=2 detour
  const crossing = makeMission({
    avoids: [legacy],
    waypoints: [
      { id: "wp-a", x: -5, y: 5, z: 10 },
      { id: "wp-b", x: 15, y: 5, z: 10 },
    ],
  });
  assert.equal(
    validateZoneRules(crossing).some((i) => i.id === "avoid-x-legacy"),
    true,
  );
  const detoured = withAvoidDetours(crossing);
  const dWps = detoured.waypoints.filter((w) => w.generatedByAvoid === "legacy");
  assert.equal(dWps.length, 2);
  assert.equal(dWps[0].x, -2);
  assert.equal(dWps[1].x, 12);
  assert.equal(Math.abs(dWps[0].y - 12) < 1e-9 || Math.abs(dWps[0].y - -2) < 1e-9, true);

  // Waypoint inside -> avoid-inside error, no avoid-x
  const inside = makeMission({
    avoids: [legacy],
    waypoints: [
      { id: "wp-in", x: 5, y: 5, z: 10 },
      { id: "wp-out", x: 15, y: 5, z: 10 },
    ],
  });
  const insideIssues = validateZoneRules(inside);
  assert.equal(
    insideIssues.some((i) => i.id === "avoid-inside-legacy-wp-in"),
    true,
  );
  assert.equal(
    insideIssues.some((i) => i.id === "avoid-x-legacy"),
    false,
  );

  // Zero height + zero clearance -> no volume
  const emptyVol = makeLegacyZone({ id: "zero", baseAltM: 0, heightM: 0, clearanceM: 0 });
  const zeroMission = makeMission({
    avoids: [emptyVol],
    waypoints: [
      { id: "wp-a", x: -5, y: 5, z: 0 },
      { id: "wp-b", x: 15, y: 5, z: 0 },
    ],
  });
  assert.deepEqual(validateZoneRules(zeroMission), []);
});

test("8. simulation-plan and simulation-curve pass mission context for overhang/step-void placed Exclusion zones", () => {
  const stepped = makePlacedZone({
    id: "sim-stepped-road",
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 0, y: 1 },
    ],
    mesh: makeSteppedRoadMesh(),
    bottomZ: 0,
    topZ: 2,
    heightM: 2,
    baseAltM: 0,
    clearanceM: 0,
  });
  const mission = {
    ...makeMission({
      avoids: [stepped],
      waypoints: [
        { id: "wp-1", x: 1.5, y: -4, z: 0.5 },
        { id: "wp-2", x: 1.5, y: 5, z: 0.5 },
        { id: "wp-3", x: 8, y: 5, z: 0.5 },
      ],
    }),
    spawn: { x: 1.5, y: -8 },
    takeoffAltM: 0.5,
  };

  const plan = buildSimPlan(mission, { includePhotoCaptureDwell: false });
  assert.ok(plan, "buildSimPlan must allow route passing through placed step void");
  assert.ok(plan.legs.length >= 2);

  // Verify smoothAndRetime keeps curve join passing safely through the overhang underside
  const overhang = makePlacedZone({
    id: "sim-overhang",
    mesh: makeBoxMesh(0, 0, 10, 10, 10, 20),
    bottomZ: 10,
    topZ: 20,
    heightM: 10,
    baseAltM: 0,
    clearanceM: 0,
  });
  const curveMission = makeMission({ avoids: [overhang] });
  const legs = [
    { ax: -5, ay: 5, az: 3, bx: 5, by: 5, bz: 3, len: 10, t0: 0, t1: 2, dwell: 0, curveGroup: "route:r1", seq: 1 },
    {
      ax: 5,
      ay: 5,
      az: 3,
      bx: 15,
      by: 8,
      bz: 3,
      len: Math.hypot(10, 3),
      t0: 2,
      t1: 4,
      dwell: 0,
      curveGroup: "route:r1",
      seq: 2,
    },
  ];
  const events = [];
  smoothAndRetime(legs, events, curveMission);
  assert.ok(
    legs.filter((leg) => leg.curve).length >= 2,
    "curve join stays enabled under overhang when mission context is passed",
  );
});

test("curve broad phase converts curved route bounds into placed surface ENU", () => {
  const mission = {
    ...makeMission({ avoids: [] }),
    terrainLayer: {
      bbox: [-2, -2, 2, 2],
      gridSize: 2,
      widthM: 400000,
      baseElevationM: 0,
      elevationsM: [10000, 10000, 10000, 10000],
    },
  };
  const converted = missionPointToSurfaceEnu(mission, p3(100000, 5, 0));
  assert.ok(Math.abs(converted.x - 100000) > 20, "terrain/geographic conversion must create a horizontal offset");
  const zone = makePlacedZone({
    id: "surface-offset-curve",
    points: [
      { x: 100020, y: -1 },
      { x: 100042, y: -1 },
      { x: 100042, y: 11 },
      { x: 100020, y: 11 },
    ],
    mesh: makeBoxMesh(100020, -1, 1450, 100042, 11, 1470),
    bottomZ: 1450,
    topZ: 1470,
    heightM: 20,
    anchorZ: 1450,
    clearanceM: 0,
  });
  mission.avoids = [zone];
  const legs = [
    {
      ax: 99990,
      ay: 5,
      az: 0,
      bx: 100000,
      by: 5,
      bz: 0,
      len: 10,
      t0: 0,
      t1: 1,
      dwell: 0,
      curveGroup: "offset",
      seq: 1,
    },
    {
      ax: 100000,
      ay: 5,
      az: 0,
      bx: 100010,
      by: 5,
      bz: 0,
      len: 10,
      t0: 1,
      t1: 2,
      dwell: 0,
      curveGroup: "offset",
      seq: 2,
    },
  ];
  smoothAndRetime(legs, [], mission);
  assert.equal(
    legs.some((leg) => leg.curve),
    false,
    "colliding join is disabled after surface-frame query",
  );
});

test("Take-off and climb inside legacy Exclusion block validation and simulation", () => {
  const { findTakeoffExclusionConflict } = require("../src/domain/exclusion-takeoff.ts");
  const zone = makeLegacyZone({
    id: "takeoff-wall",
    points: [p3(-3, -3, 0), p3(3, -3, 0), p3(3, 3, 0), p3(-3, 3, 0)],
    baseAltM: 0,
    heightM: 20,
    clearanceM: 0,
  });
  const mission = {
    ...makeMission({ avoids: [zone], waypoints: [{ x: 20, y: 0, z: 15 }] }),
    spawn: { x: 0, y: 0 },
    drones: [{ id: "drone-1", home: { x: 0, y: 0 } }],
    takeoffAltM: 12,
  };
  const conflict = findTakeoffExclusionConflict(mission);
  assert.equal(conflict?.zone.id, zone.id);
  assert.ok(validateZoneRules(mission).some((issue) => issue.id === `avoid-takeoff-${zone.id}-drone-1`));
  assert.equal(buildSimPlan(mission), null);
  assert.equal(buildFleetSimPlan(mission), null);
});

test("Take-off keeps a 1 m minimum standoff around Snap, Offset, and legacy Exclusion boxes", () => {
  const { findTakeoffExclusionConflict } = require("../src/domain/exclusion-takeoff.ts");
  const zones = [
    makePlacedZone({
      id: "takeoff-snap-standoff",
      mode: "surface",
      mesh: makeBoxMesh(0, 0, 0, 10, 10, 20),
      bottomZ: 0,
      topZ: 20,
      heightM: 20,
      baseAltM: 0,
      clearanceM: 0,
    }),
    makePlacedZone({
      id: "takeoff-offset-standoff",
      mode: "offset",
      minimumGapM: 0,
      mesh: makeBoxMesh(0, 0, 0, 10, 10, 20),
      bottomZ: 0,
      topZ: 20,
      heightM: 20,
      baseAltM: 0,
      clearanceM: 0,
    }),
    makeLegacyZone({
      id: "takeoff-legacy-standoff",
      points: [p3(0, 0, 0), p3(10, 0, 0), p3(10, 10, 0), p3(0, 10, 0)],
      baseAltM: 0,
      heightM: 20,
      clearanceM: 0,
    }),
  ];

  for (const zone of zones) {
    for (const home of [p3(5, 5, 0), p3(-0.5, 5, 0)]) {
      const mission = {
        ...makeMission({ avoids: [zone] }),
        spawn: { x: home.x, y: home.y },
        drones: [{ id: "drone-1", home: { x: home.x, y: home.y } }],
        takeoffAltM: 12,
      };
      assert.equal(findTakeoffExclusionConflict(mission)?.zone.id, zone.id, `${zone.id} blocks ${home.x},${home.y}`);
      assert.ok(
        validateZoneRules(mission).some((issue) => issue.id === `avoid-takeoff-${zone.id}-drone-1`),
        `${zone.id} is surfaced by Take-off validation`,
      );
    }

    const clearMission = {
      ...makeMission({ avoids: [zone] }),
      spawn: { x: -1.5, y: 5 },
      drones: [{ id: "drone-1", home: { x: -1.5, y: 5 } }],
      takeoffAltM: 12,
    };
    assert.equal(findTakeoffExclusionConflict(clearMission), null, `${zone.id} allows 1.5 m standoff`);
    assert.equal(
      validateZoneRules(clearMission).some((issue) => issue.id === `avoid-takeoff-${zone.id}-drone-1`),
      false,
      `${zone.id} has no Take-off validation issue at 1.5 m`,
    );
  }
});
