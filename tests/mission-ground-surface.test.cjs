const test = require("node:test");
const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");
const { createMissionGroundSurface } = require("../src/domain/mission-ground-surface.ts");
const { emptyMission, placementInputKey } = require("../src/domain/mission-model.ts");
const { exclusionTerrainElevation, geodeticToSurfaceEnu } = require("../src/domain/exclusion-coordinate-frame.ts");
const { sampleMissionTerrainElevation } = require("../src/features/scene/mapspace-terrain-provider.ts");
const { checkPlacedExclusionReady } = require("../src/domain/avoid-detour.ts");
const { placedExclusionPoint } = require("../src/domain/exclusion-placement-record.ts");
const { resolveEditedAvoidRequest } = require("../src/features/design/exclusion-edit-ruler.ts");

const layer = {
  center: { lat: 0, lon: 0 },
  widthM: 2200,
  coverageRadiusM: 1000,
  bbox: [-0.01, -0.01, 0.01, 0.01],
  sourceResolutionM: 30,
  sourceFileName: "gedtm30-cliff.tif",
  horizontalReference: "EPSG:4326",
  verticalReference: "EPSG:3855",
  gridSize: 3,
  baseElevationM: 0,
  elevationsM: [0, 0, 358, 0, 0, 358, 0, 0, 358],
};
const mission = { ...emptyMission(), worldType: "2D", origin: { lat: 0, lng: 0 }, terrainLayer: layer };
const ray = (origin, direction) => ({ origin, direction });

test("mission ground ray hits DTM vertically and across a steep oblique cliff", () => {
  const surface = createMissionGroundSurface(mission);
  const vertical = surface.queryRay(ray({ x: 0, y: 0, z: 500 }, { x: 0, y: 0, z: -1 }));
  assert.equal(vertical.ok, true);
  assert.ok(vertical.hit);
  const verticalExpected = geodeticToSurfaceEnu(0, 0, exclusionTerrainElevation(layer, 0, 0), mission.origin);
  assert.ok(Math.abs(vertical.hit.position.z - verticalExpected.z) < 0.05);

  const oblique = surface.queryRay(ray({ x: -1000, y: 0, z: 250 }, { x: 1, y: 0, z: -0.08 }));
  assert.equal(oblique.ok, true);
  assert.ok(oblique.hit, "oblique ray crosses DTM cliff");
  const signedResidual = Math.abs(oblique.hit.position.z - (250 - 0.08 * (oblique.hit.position.x + 1000)));
  assert.ok(signedResidual <= 0.05, `oblique hit residual ${signedResidual}`);
});

test("mission ground without DTM hits ellipsoid ground", () => {
  const noTerrain = { ...mission, terrainLayer: undefined };
  const hit = createMissionGroundSurface(noTerrain).queryRay(ray({ x: 0, y: 0, z: 100 }, { x: 0, y: 0, z: -1 }));
  assert.equal(hit.ok, true);
  assert.ok(hit.hit);
  assert.ok(Math.abs(hit.hit.position.z) < 0.05);
});

test("terrain edge fade agrees between ENU resolver and Cesium provider in degrees", () => {
  const cesium = {
    Math: { toRadians: (value) => (value * Math.PI) / 180 },
    Rectangle: {
      fromDegrees: (west, south, east, north) => ({
        west: (west * Math.PI) / 180,
        south: (south * Math.PI) / 180,
        east: (east * Math.PI) / 180,
        north: (north * Math.PI) / 180,
      }),
    },
  };
  for (const longitude of [-0.01, -0.0098, -0.005, 0, 0.0098, 0.01]) {
    const expected = exclusionTerrainElevation(layer, longitude, 0.001);
    assert.ok(Math.abs(sampleMissionTerrainElevation(cesium, layer, longitude, 0.001) - expected) < 1e-6);
  }
});

test("terrain revision changes on cell and origin edits; 512 square GEDTM30 stays fast", () => {
  const first = createMissionGroundSurface(mission).identity.revisionId;
  const changed = { ...layer, elevationsM: [...layer.elevationsM] };
  changed.elevationsM[4] += 0.001;
  assert.notEqual(createMissionGroundSurface({ ...mission, terrainLayer: changed }).identity.revisionId, first);
  assert.notEqual(
    createMissionGroundSurface({ ...mission, origin: { lat: 0.001, lng: 0 } }).identity.transformKey,
    createMissionGroundSurface(mission).identity.transformKey,
  );

  const largeLayer = {
    ...layer,
    sourceFileName: "gedtm30-large.tif",
    gridSize: 512,
    widthM: 5120,
    elevationsM: Array.from({ length: 512 * 512 }, () => 12.5),
  };
  const start = performance.now();
  const large = createMissionGroundSurface({ ...mission, terrainLayer: largeLayer });
  const elapsed = performance.now() - start;
  assert.equal(large.ready, true);
  assert.ok(large.identity.revisionId.length > 8);
  assert.ok(elapsed < 100, `512x512 terrain build took ${elapsed.toFixed(2)} ms`);
});

function box() {
  return {
    frame: "MISSION_ENU_METERS",
    vertices: [
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 },
      { x: 10, y: 10, z: 0 },
      { x: 0, y: 10, z: 0 },
      { x: 0, y: 0, z: 10 },
      { x: 10, y: 0, z: 10 },
      { x: 10, y: 10, z: 10 },
      { x: 0, y: 10, z: 10 },
    ],
    indices: [
      0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
    ],
  };
}
function placed2dFixture() {
  const source = { worldId: "mission-2d-ground", revisionId: "dtm-rev", assetId: "dtm:test", transformKey: "enu:0:0" };
  const points = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];
  const zone = { id: "z1", zoneKind: "exclusion", shape: "polygon", points, heightM: 10, baseAltM: 0 };
  const anchors = points.map((point, index) => ({
    frame: "MISSION_ENU_METERS",
    identity: source,
    primitiveId: "mission-dtm-ground",
    triangleIndex: index,
    position: { ...point, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
    barycentric: [1, 0, 0],
    distanceM: 1,
    side: "front",
  }));
  const recipe = { version: 1, mode: "surface", minimumGapM: 0, source, anchors };
  zone.placement = { ...recipe, resolved: { key: placementInputKey(zone, recipe), mesh: box(), bottomZ: 0, topZ: 10 } };
  return { source, zone, points };
}

test("2D placed zones allow stale mission worldId and fail closed after switching to 3D", () => {
  const { zone } = placed2dFixture();
  const staleMission = { ...emptyMission(), worldType: "2D", worldId: "old-world", avoids: [zone] };
  assert.equal(checkPlacedExclusionReady(staleMission, zone).ok, true);
  assert.equal(placedExclusionPoint(staleMission, zone, { x: 5, y: 5, z: 5 }).ok, true);
  const switched = { ...staleMission, worldType: "3D" };
  assert.equal(checkPlacedExclusionReady(switched, zone).diagnostic.code, "STALE_WORLD");
  assert.equal(placedExclusionPoint(switched, zone, { x: 5, y: 5, z: 5 }).diagnostic.code, "STALE_WORLD");
});

test("forced surface move re-queries every anchor instead of retaining old Z", async () => {
  const { source, zone, points } = placed2dFixture();
  let queryCount = 0;
  let resolved;
  const snaps = points.map((point, index) => ({
    frame: "MISSION_ENU_METERS",
    identity: source,
    primitiveId: "mission-dtm-ground",
    triangleIndex: index,
    position: { ...point, z: 25 },
    normal: { x: 0, y: 0, z: 1 },
    barycentric: [1, 0, 0],
    distanceM: 1,
    side: "front",
  }));
  await resolveEditedAvoidRequest({
    zone,
    mode: "surface",
    minimumGapM: 0,
    heightM: 10,
    expectedSeq: 1,
    getSeq: () => 1,
    getLatest: () => zone,
    forceResnapSurface: true,
    queryRay: async () => {
      const item = snaps[queryCount++];
      return { ok: true, hit: item };
    },
    resolvePlacement: async (request) => ({
      ok: true,
      requestKey: request.requestKey,
      source,
      mesh: box(),
      bottomZ: 25,
      topZ: 35,
    }),
    onFail: () => assert.fail("moved corners should re-resolve"),
    onResolved: (value) => {
      resolved = value;
    },
  });
  assert.equal(queryCount, points.length);
  assert.ok(resolved);
  assert.ok(resolved.zone.placement.anchors.every((anchor) => anchor.position.z === 25));
});
