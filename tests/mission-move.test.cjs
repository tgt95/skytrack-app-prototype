const test = require("node:test");
const assert = require("node:assert/strict");
const { emptyMission } = require("../src/domain/mission-model.ts");
const { placementInputKey } = require("../src/domain/exclusion-placement-record.ts");
const {
  resolveMoveTargetLabel,
  resolveMoveTargetCenter,
  resolveMoveReferenceAltitude,
  clampMoveDelta,
  translateMissionTargetXY,
} = require("../src/domain/mission-move.ts");

const clone = (value) => JSON.parse(JSON.stringify(value));
const square = (x = 0, y = 0, size = 20) => [
  { x, y },
  { x: x + size, y },
  { x: x + size, y: y + size },
  { x, y: y + size },
];

function placedZone(id, zoneKind) {
  const points = square(10, 20, 8);
  const source = { worldId: "world", revisionId: "1", assetId: "mesh", transformKey: "frame" };
  const anchors = points.map((point, index) => ({
    frame: "MISSION_ENU_METERS",
    identity: { ...source },
    primitiveId: "road",
    triangleIndex: index,
    position: { ...point, z: 4 },
    normal: { x: 0, y: 0, z: 1 },
    barycentric: [1, 0, 0],
    distanceM: 1,
    side: "front",
  }));
  const zone = { id, label: id, zoneKind, shape: "polygon", points, heightM: 8, baseAltM: 2 };
  const recipe = { version: 1, mode: "surface", minimumGapM: 0, source, anchors };
  zone.placement = {
    ...recipe,
    resolved: {
      key: placementInputKey(zone, recipe),
      bottomZ: 4,
      topZ: 12,
      mesh: { frame: "MISSION_ENU_METERS", vertices: points.map((point) => ({ ...point, z: 4 })), indices: [] },
    },
  };
  return zone;
}

test("resolves labels, centers, and reference altitudes for route, area, and avoid targets", () => {
  const mission = emptyMission();
  mission.worldType = "2D";
  mission.routes = [{ id: "r1", label: "North route", targetSpeedMS: 3 }];
  mission.waypoints = [
    { id: "w1", seq: 1, x: 2, y: 4, z: 9, actions: [], routeId: "r1" },
    { id: "w2", seq: 2, x: 6, y: 8, z: 5, actions: [], routeId: "r1" },
    { id: "generated", seq: 3, x: 100, y: 100, z: 1, actions: [], generatedByArea: "a1" },
  ];
  mission.areas = [
    {
      id: "a1",
      label: "Survey",
      points: square(),
      shape: "cylinder",
      center: { x: 7, y: 8 },
      radiusM: 4,
      reconnaissance: { enabled: true, altitudeM: 42 },
    },
  ];
  mission.avoids = [placedZone("z1", "inclusion")];
  assert.equal(resolveMoveTargetLabel(mission, { kind: "route", id: "r1" }), "North route");
  assert.equal(resolveMoveTargetLabel(mission, { kind: "area", id: "a1" }), "Survey");
  assert.equal(resolveMoveTargetLabel(mission, { kind: "avoid", id: "z1" }), "z1");
  assert.deepEqual(resolveMoveTargetCenter(mission, { kind: "route", id: "r1" }), { x: 4, y: 6 });
  assert.deepEqual(resolveMoveTargetCenter(mission, { kind: "area", id: "a1" }), { x: 7, y: 8 });
  assert.deepEqual(resolveMoveTargetCenter(mission, { kind: "avoid", id: "z1" }), { x: 14, y: 24 });
  assert.equal(resolveMoveReferenceAltitude(mission, { kind: "route", id: "r1" }), 9);
  assert.equal(resolveMoveReferenceAltitude(mission, { kind: "area", id: "a1" }), 42);
  assert.equal(resolveMoveReferenceAltitude(mission, { kind: "avoid", id: "z1" }), 4);
  assert.deepEqual(resolveMoveTargetCenter(mission, { kind: "route", id: "missing" }), {
    x: mission.spawn.x,
    y: mission.spawn.y,
  });
});

test("clamps rigid translation at mission bounds and rounds to tenths", () => {
  const points = [
    { x: 1999, y: -1999 },
    { x: 1900, y: -1800 },
  ];
  assert.deepEqual(clampMoveDelta(points, 500, -500), { dx: 1, dy: -1 });
  assert.deepEqual(clampMoveDelta(points, 0.26, 0.24, "2D"), { dx: 0.3, dy: 0.2 });
  const delta = clampMoveDelta(points, 100, 100);
  assert.deepEqual(
    points.map((point) => ({ x: point.x + delta.dx, y: point.y + delta.dy })),
    [
      { x: 2000, y: -1899 },
      { x: 1901, y: -1700 },
    ],
  );
});

test("moves authored Route waypoints and preserves altitude, actions, sequence, and input", () => {
  const mission = emptyMission();
  mission.routes = [{ id: "r1", label: "Route", targetSpeedMS: 2 }];
  mission.waypoints = [
    {
      id: "authored",
      seq: 7,
      x: 1,
      y: 2,
      z: 33,
      actions: [{ id: "act", kind: "wait", label: "Wait", durationS: 2 }],
      altitudeOverrideM: 38,
      routeId: "r1",
    },
    { id: "area-gen", seq: 8, x: 3, y: 4, z: 5, actions: [], generatedByArea: "a1" },
  ];
  const before = clone(mission);
  const moved = translateMissionTargetXY(mission, { kind: "route", id: "r1" }, 5.04, -1.06, {
    skipRoutingRefresh: true,
  });
  assert.deepEqual(moved.waypoints[0], { ...mission.waypoints[0], x: 6, y: 0.9 });
  assert.equal(moved.waypoints[0].z, 33);
  assert.equal(moved.waypoints[0].seq, 7);
  assert.equal(moved.waypoints[0].altitudeOverrideM, 38);
  assert.deepEqual(moved.waypoints[0].actions, mission.waypoints[0].actions);
  assert.equal(moved.waypoints[1], mission.waypoints[1]);
  assert.deepEqual(mission, before);
  assert.equal(translateMissionTargetXY(mission, { kind: "route", id: "r1" }, 0.01, 0.01), mission);
});

test("moves Area geometry and regenerates scan waypoints", () => {
  const mission = emptyMission();
  mission.worldType = "2D";
  mission.areas = [
    { id: "a1", label: "Area", points: square(0, 0, 40), lineSpacingM: 10, orientationDeg: 0, paddingM: 0 },
  ];
  const initial = translateMissionTargetXY(mission, { kind: "area", id: "a1" }, 0, 0, { skipRoutingRefresh: true });
  assert.equal(initial, mission);
  const moved = translateMissionTargetXY(mission, { kind: "area", id: "a1" }, 10, 5);
  assert.deepEqual(moved.areas[0].points, square(10, 5, 40));
  assert.ok(moved.waypoints.some((waypoint) => waypoint.generatedByArea === "a1"));
  assert.ok(
    moved.waypoints
      .filter((waypoint) => waypoint.generatedByArea === "a1")
      .every((waypoint) => waypoint.x >= 10 && waypoint.y >= 5),
  );
  assert.equal(mission.waypoints.length, 0);
});

test("moves placed Avoid and Inclusion previews with refreshed placement keys", () => {
  const zones = [placedZone("avoid", "exclusion"), placedZone("include", "inclusion")];
  const mission = { ...emptyMission(), avoids: zones };
  const before = clone(mission);
  const moved = translateMissionTargetXY(mission, { kind: "avoid", id: "avoid" }, 3, -2, { skipRoutingRefresh: true });
  for (const zone of moved.avoids) {
    if (zone.id === "avoid") {
      assert.deepEqual(zone.points, square(13, 18, 8));
      assert.deepEqual(zone.placement.anchors[0].position, { x: 13, y: 18, z: 4 });
      assert.deepEqual(zone.placement.resolved.mesh.vertices[0], { x: 13, y: 18, z: 4 });
      assert.equal(zone.placement.resolved.key, placementInputKey(zone, zone.placement));
    } else assert.equal(zone, zones[1]);
  }
  assert.deepEqual(mission, before);
});

test("all five semantic move kinds translate their target while preserving zone kind and placement", () => {
  const targets = [
    { kind: "route", id: "r1" },
    { kind: "area", id: "a1" },
    { kind: "avoid", id: "z-avoid" },
    { kind: "inclusion", id: "z-inclusion" },
    { kind: "noLanding", id: "z-no-landing" },
  ];
  const mission = {
    ...emptyMission(),
    worldType: "2D",
    routes: [{ id: "r1", label: "Route", targetSpeedMS: 3 }],
    waypoints: [{ id: "w1", seq: 1, x: 1, y: 2, z: 9, actions: [], routeId: "r1" }],
    areas: [{ id: "a1", label: "Area", points: square(), lineSpacingM: 10, orientationDeg: 0, paddingM: 0 }],
    avoids: [
      placedZone("z-avoid", "exclusion"),
      placedZone("z-inclusion", "inclusion"),
      placedZone("z-no-landing", "noLanding"),
    ],
  };
  for (const target of targets) {
    const moved = translateMissionTargetXY(mission, target, 2, 3, { skipRoutingRefresh: true });
    assert.notEqual(moved, mission, `${target.kind} should move its target`);
    if (target.kind === "route") assert.deepEqual(moved.waypoints[0], { ...mission.waypoints[0], x: 3, y: 5 });
    if (target.kind === "area") assert.deepEqual(moved.areas[0].points, square(2, 3));
    if (["avoid", "inclusion", "noLanding"].includes(target.kind)) {
      const original = mission.avoids.find((zone) => zone.id === target.id);
      const translated = moved.avoids.find((zone) => zone.id === target.id);
      assert.equal(translated.zoneKind, original.zoneKind);
      assert.equal(translated.placement.mode, original.placement.mode);
      assert.deepEqual(translated.placement.anchors[0].position, { x: 12, y: 23, z: 4 });
    }
  }
});
