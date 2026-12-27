const test = require("node:test");
const assert = require("node:assert/strict");
const {
  emptyMission,
  snapshotOf,
  missionFromSnapshot,
  missionToCode,
  missionFromCode,
  isPointInsidePlacedInclusion,
  isSegmentInsidePlacedInclusion,
} = require("../src/domain/mission-model.ts");
const {
  placementInputKey,
  validateExclusionPlacementRecord,
  placementSourceMatches,
  placedExclusionReady,
  placedExclusionPoint,
  placedExclusionSegment,
} = require("../src/domain/exclusion-placement-record.ts");
const { missionPointToSurfaceEnu } = require("../src/domain/exclusion-coordinate-frame.ts");
const { circleFootprint } = require("../src/domain/area-scan.ts");
const source = { worldId: "world-fixture", revisionId: "1", assetId: "asset-fixture", transformKey: "calibration-1" };
const p = (x, y, z) => ({ x, y, z });
function box(min = [0, 0, 0], size = [10, 10, 10]) {
  const [x, y, z] = min,
    [a, b, c] = size;
  return {
    frame: "MISSION_ENU_METERS",
    vertices: [
      [x, y, z],
      [x + a, y, z],
      [x + a, y + b, z],
      [x, y + b, z],
      [x, y, z + c],
      [x + a, y, z + c],
      [x + a, y + b, z + c],
      [x, y + b, z + c],
    ].map(([x, y, z]) => p(x, y, z)),
    indices: [
      0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
    ],
  };
}
function fixture(mode = "surface", min = [0, 0, 0], size = [10, 10, 10]) {
  const [x, y, z] = min,
    [a, b, c] = size;
  const points = [
    { x, y },
    { x: x + a, y },
    { x: x + a, y: y + b },
    { x, y: y + b },
  ];
  const zone = {
    id: "exclusion-one",
    label: "Exclusion zone 1",
    zoneKind: "exclusion",
    shape: "polygon",
    points,
    heightM: c,
    clearanceM: 2,
    baseAltM: 0,
  };
  const anchors = points.map((v, index) => ({
    frame: "MISSION_ENU_METERS",
    identity: { ...source },
    primitiveId: "road",
    triangleIndex: index,
    position: p(v.x, v.y, z),
    normal: p(0, 0, 1),
    barycentric: [1, 0, 0],
    distanceM: 1,
    side: "front",
  }));
  const recipe = { version: 1, mode, minimumGapM: mode === "offset" ? 2 : 0, source: { ...source }, anchors };
  zone.placement = {
    ...recipe,
    resolved: { key: placementInputKey(zone, recipe), mesh: box(min, size), bottomZ: z, topZ: z + c },
  };
  const mission = { ...emptyMission(), worldId: source.worldId, origin: { lng: 0, lat: 0 }, avoids: [zone] };
  return { mission, zone };
}
const clone = (v) => JSON.parse(JSON.stringify(v));

test("both placement modes survive snapshot and Code roundtrip with exact recipe key and negative ENU", () => {
  for (const mode of ["surface", "offset"]) {
    const { mission, zone } = fixture(mode, [-2, -2, -10], [4, 4, 3]);
    const restored = missionFromSnapshot(snapshotOf(mission));
    assert.deepEqual(restored.avoids[0].placement, zone.placement);
    const code = missionToCode(mission),
      result = missionFromCode(code, mission);
    assert.equal(result.error, null);
    assert.ok(result.mission);
    const imported = result.mission.avoids[0];
    assert.notEqual(imported.id, zone.id);
    assert.deepEqual(imported.placement, zone.placement);
    assert.equal(placementInputKey(imported, imported.placement), zone.placement.resolved.key);
    assert.equal(imported.placement.resolved.mesh.vertices[0].z, -10);
  }
});
test("legacy zone omits placement and keeps saved legacy semantics", () => {
  const { mission, zone } = fixture();
  delete zone.placement;
  zone.baseAltM = 7;
  const restored = missionFromSnapshot(snapshotOf(mission));
  assert.equal(restored.avoids[0].placement, undefined);
  assert.equal(restored.avoids[0].baseAltM, 7);
  const code = JSON.parse(missionToCode(mission));
  assert.equal(Object.hasOwn(code.avoids[0], "placement"), false);
  const imported = missionFromCode(JSON.stringify(code), mission);
  assert.equal(imported.error, null);
  assert.equal(imported.mission.avoids[0].placement, undefined);
  assert.equal(placedExclusionReady(zone).diagnostic.code, "UNSUPPORTED_PLACEMENT");
});
test("unresolved recipe stays valid but never becomes ready or falls back to scalar volume", () => {
  const { mission, zone } = fixture();
  delete zone.placement.resolved;
  assert.equal(validateExclusionPlacementRecord(zone.placement, zone).ok, true);
  assert.equal(missionFromSnapshot(snapshotOf(mission)).avoids[0].placement.resolved, undefined);
  assert.equal(placedExclusionPoint(mission, zone, p(1, 1, 1)).diagnostic.code, "UNRESOLVED_PLACEMENT");
  assert.equal(placedExclusionSegment(mission, zone, p(-1, 1, 1), p(11, 1, 1)).diagnostic.code, "UNRESOLVED_PLACEMENT");
});
test("malformed records, provenance, open mesh and oversized numeric payloads reject explicitly", () => {
  const { zone } = fixture();
  const mutations = [
    (r) => {
      r.version = 2;
    },
    (r) => {
      r.mode = "manual";
    },
    (r) => {
      r.minimumGapM = NaN;
    },
    (r) => {
      r.source.worldId = "";
    },
    (r) => {
      r.anchors[0].identity.assetId = "other";
    },
    (r) => {
      r.anchors[0].normal.z = 0;
    },
    (r) => {
      r.anchors[0].barycentric = [1, 1, 0];
    },
    (r) => {
      r.anchors[0].triangleIndex = -1;
    },
    (r) => {
      r.anchors[0].position.z = Infinity;
    },
    (r) => {
      r.resolved.topZ = r.resolved.bottomZ;
    },
    (r) => {
      r.resolved.mesh.indices.splice(0, 3);
    },
    (r) => {
      r.resolved.mesh.vertices[0].z = NaN;
    },
    (r) => {
      r.resolved.mesh.vertices = Array.from({ length: 50001 }, () => p(0, 0, 0));
    },
    (r) => {
      r.resolved.mesh.indices = Array(150003).fill(0);
    },
    (r) => {
      r.loading = true;
    },
    (r) => {
      r.anchors = Array(257).fill(r.anchors[0]);
    },
  ];
  for (const mutate of mutations) {
    const record = clone(zone.placement);
    mutate(record);
    assert.equal(validateExclusionPlacementRecord(record, zone).ok, false);
  }
  const inverted = clone(zone.placement);
  for (let i = 0; i < inverted.resolved.mesh.indices.length; i += 3) {
    const t = inverted.resolved.mesh.indices;
    [t[i + 1], t[i + 2]] = [t[i + 2], t[i + 1]];
  }
  assert.equal(validateExclusionPlacementRecord(inverted, zone).ok, false);
});
test("stale settings/boundary/key and other World revision cannot pass readiness", () => {
  const { zone } = fixture();
  assert.equal(placedExclusionReady({ ...zone, heightM: 11 }).diagnostic.code, "STALE_RESOLUTION");
  const moved = clone(zone);
  moved.points[0].x = -1;
  moved.placement.anchors[0].position.x = -1;
  assert.equal(placedExclusionReady(moved).diagnostic.code, "STALE_RESOLUTION");
  const stale = clone(zone);
  stale.placement.resolved.key = "old";
  assert.equal(placedExclusionReady(stale).diagnostic.code, "STALE_RESOLUTION");
  assert.equal(placedExclusionReady(zone, { ...source, revisionId: "2" }).diagnostic.code, "STALE_WORLD");
  assert.equal(placementSourceMatches(zone.placement, source), true);
  assert.equal(placementSourceMatches(zone.placement, { ...source, transformKey: "other" }), false);
});
test("Code/snapshot reject invalid or unsupported extension without applying a legacy mission", () => {
  const { mission } = fixture();
  const text = JSON.parse(missionToCode(mission));
  text.avoids[0].placement.version = 99;
  assert.equal(missionFromCode(JSON.stringify(text), mission).mission, null);
  const stale = JSON.parse(snapshotOf(mission));
  stale.avoids[0].placement.resolved.key = "stale";
  assert.throws(() => missionFromSnapshot(JSON.stringify(stale)), /invalid shape/);
  for (const mutation of [
    (c) => {
      c.avoids[0].zoneKind = "noLanding";
    },
    (c) => {
      c.areas = [c.avoids[0]];
      c.avoids = [];
    },
  ]) {
    const code = JSON.parse(missionToCode(mission));
    mutation(code);
    const result = missionFromCode(JSON.stringify(code), mission);
    assert.equal(result.mission, null);
    assert.match(result.error, /placement/i);
  }
});
test("surface and offset placement records accept Inclusion polygons", () => {
  for (const mode of ["surface", "offset"]) {
    const { mission, zone } = fixture(mode);
    zone.zoneKind = "inclusion";
    assert.equal(validateExclusionPlacementRecord(zone.placement, zone).ok, true);
    assert.ok(missionFromSnapshot(snapshotOf(mission)).avoids[0].placement);
    assert.ok(missionFromCode(missionToCode(mission), mission).mission);
  }
});
test("surface and offset placement records accept Exclusion and Inclusion cylinders through Code and snapshot roundtrip", () => {
  for (const mode of ["surface", "offset"]) {
    for (const zoneKind of ["exclusion", "inclusion"]) {
      const { mission, zone } = fixture(mode, [0, 0, 0], [10, 10, 10]);
      const center = { x: 5, y: 5 };
      zone.shape = "cylinder";
      zone.zoneKind = zoneKind;
      zone.points = circleFootprint(center, 5);
      zone.placement.anchors = zone.points.map((point, index) => ({
        ...zone.placement.anchors[index % 4],
        position: p(point.x, point.y, 0),
      }));
      zone.placement.resolved.key = placementInputKey(zone, zone.placement);

      assert.equal(validateExclusionPlacementRecord(zone.placement, zone).ok, true);
      const snapshotMission = missionFromSnapshot(snapshotOf(mission));
      assert.equal(snapshotMission.avoids[0].shape, "cylinder");
      assert.deepEqual(snapshotMission.avoids[0].placement, zone.placement);
      const codeResult = missionFromCode(missionToCode(mission), mission);
      assert.equal(codeResult.error, null);
      assert.equal(codeResult.mission.avoids[0].shape, "cylinder");
      assert.deepEqual(codeResult.mission.avoids[0].placement, zone.placement);
    }
  }
});
test("placed Inclusion point and segment queries fail closed with placement diagnostics", () => {
  const { mission, zone } = fixture();
  zone.zoneKind = "inclusion";
  delete zone.placement.resolved;
  const point = isPointInsidePlacedInclusion(p(5, 5, 5), zone, mission);
  const segment = isSegmentInsidePlacedInclusion(p(4, 5, 5), p(6, 5, 5), zone, mission);
  assert.equal(point.ok, false);
  assert.equal(point.diagnostic.code, "UNRESOLVED_PLACEMENT");
  assert.equal(segment.ok, false);
  assert.equal(segment.diagnostic.code, "UNRESOLVED_PLACEMENT");
});
test("surface Inclusion queries accept nonnegative pit-floor points below rim caps only inside the footprint", () => {
  const { mission, zone } = fixture("surface", [0, 0, 0], [10, 10, 10]);
  zone.zoneKind = "inclusion";
  mission.drones = [{ id: "pit-drone", name: "Pit drone", home: p(5, 5), homeElevationM: -5 }];
  assert.deepEqual(isPointInsidePlacedInclusion(p(5, 5, 0), zone, mission), { ok: true, hit: true });
  assert.deepEqual(isSegmentInsidePlacedInclusion(p(5, 5, 0), p(6, 5, 0), zone, mission), { ok: true, hit: true });
  assert.deepEqual(isPointInsidePlacedInclusion(p(5, 5, -0.1), zone, mission), { ok: true, hit: false });
  assert.deepEqual(isPointInsidePlacedInclusion(p(11, 5, 0), zone, mission), { ok: true, hit: false });
  assert.deepEqual(isPointInsidePlacedInclusion(p(6, 5, 11), zone, mission), { ok: true, hit: false });
  assert.deepEqual(isSegmentInsidePlacedInclusion(p(5, 5, 0), p(11, 5, 0), zone, mission), { ok: true, hit: false });
});
test("validation returns detached arrays/vectors and key is independent of zone ID", () => {
  const { zone } = fixture();
  const before = JSON.stringify(zone);
  const validated = validateExclusionPlacementRecord(zone.placement, zone);
  assert.equal(validated.ok, true);
  validated.placement.anchors[0].position.z = 999;
  validated.placement.resolved.mesh.indices[0] = 999;
  validated.placement.source.assetId = "changed";
  assert.equal(JSON.stringify(zone), before);
  assert.equal(placementInputKey({ ...zone, id: "different" }, zone.placement), zone.placement.resolved.key);
});
test("placed record cache detects in-place mesh vertex and index mutations", () => {
  const { mission, zone } = fixture();
  assert.equal(placedExclusionPoint(mission, zone, p(5, 5, 5)).inside, true);
  for (const vertex of zone.placement.resolved.mesh.vertices) vertex.x += 100;
  assert.equal(placedExclusionPoint(mission, zone, p(5, 5, 5)).inside, false);
  assert.equal(placedExclusionPoint(mission, zone, p(105, 5, 5)).inside, true);
  zone.placement.resolved.mesh.indices[0] = 999;
  assert.equal(placedExclusionReady(zone).diagnostic.code, "INVALID_PLACEMENT");
  assert.equal(placedExclusionPoint(mission, zone, p(105, 5, 5)).diagnostic.code, "INVALID_PLACEMENT");
});
test("placed record cache detects exact sub-millimeter and non-finite vertex mutations", () => {
  const { zone } = fixture();
  const initial = placedExclusionReady(zone);
  assert.equal(initial.ok, true);
  const cachedHeight = initial.placement.resolved.mesh.vertices[0].z;
  zone.placement.resolved.mesh.vertices[0].z += 1e-5;
  const updated = placedExclusionReady(zone);
  assert.equal(updated.ok, true);
  assert.equal(updated.placement.resolved.mesh.vertices[0].z, cachedHeight + 1e-5);
  assert.notEqual(updated.placement.resolved.mesh, initial.placement.resolved.mesh);
  zone.placement.resolved.mesh.vertices[0].x = NaN;
  assert.equal(placedExclusionReady(zone).diagnostic.code, "INVALID_PLACEMENT");
});
test("query adapters compare exact rendered-frame positions using actual ground callback", () => {
  const { mission, zone } = fixture("surface", [-1, -1, 100], [2, 2, 2]);
  const routePoint = p(0, 0, 1),
    resolveGround = () => 100;
  const actual = placedExclusionPoint(mission, zone, routePoint, { resolveGround });
  assert.equal(actual.ok, true);
  assert.equal(actual.inside, true);
  assert.deepEqual(actual.pointEnu, missionPointToSurfaceEnu(mission, routePoint, resolveGround));
  assert.equal(placedExclusionPoint(mission, zone, routePoint).inside, false);
  const invalid = placedExclusionPoint(mission, zone, routePoint, {
    resolveGround: () => {
      throw new Error("unavailable ground");
    },
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostic.code, "INVALID_QUERY");
  assert.equal(placedExclusionPoint({ ...mission, worldId: "other" }, zone, routePoint).diagnostic.code, "STALE_WORLD");
});
test("segment adapters detect thin crossing and point clearance geometrically", () => {
  const { mission, zone } = fixture("surface", [0, 0, 0], [0.001, 1, 1]);
  const result = placedExclusionSegment(mission, zone, p(-1, 0.5, 0.5), p(1, 0.5, 0.5));
  assert.equal(result.ok, true);
  assert.equal(result.intersects, true);
  const { mission: wideMission, zone: wideZone } = fixture("surface", [0, 0, 0], [1, 1, 1]);
  const point = p(-0.05, 0.5, 0.5);
  assert.equal(placedExclusionPoint(wideMission, wideZone, point).inside, false);
  assert.equal(placedExclusionPoint(wideMission, wideZone, point, { clearanceM: 0.1 }).inside, true);
  assert.equal(placedExclusionPoint(wideMission, wideZone, point, { clearanceM: -1 }).diagnostic.code, "INVALID_QUERY");
});

test("persisted 3D cavity keeps multiple free-space intervals at one XY in query adapters", () => {
  const { mission, zone } = fixture();
  const inner = box([3, 3, 3], [4, 4, 4]);
  const outer = zone.placement.resolved.mesh;
  const base = outer.vertices.length;
  const reversed = [];
  for (let i = 0; i < inner.indices.length; i += 3) {
    reversed.push(inner.indices[i] + base, inner.indices[i + 2] + base, inner.indices[i + 1] + base);
  }
  zone.placement.resolved.mesh = {
    frame: "MISSION_ENU_METERS",
    vertices: [...outer.vertices, ...inner.vertices],
    indices: [...outer.indices, ...reversed],
  };
  const restored = missionFromSnapshot(snapshotOf(mission));
  const savedZone = restored.avoids[0];
  assert.deepEqual(
    [1, 5, 9].map((z) => placedExclusionPoint(restored, savedZone, p(5, 5, z)).inside),
    [true, false, true],
  );
  assert.equal(placedExclusionSegment(restored, savedZone, p(5, 5, 4), p(5, 5, 6)).intersects, false);
  assert.equal(placedExclusionSegment(restored, savedZone, p(5, 5, -1), p(5, 5, 11)).intersects, true);
});
