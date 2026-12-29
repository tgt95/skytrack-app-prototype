const test = require("node:test");
const assert = require("node:assert/strict");
const { restoreMissionWorldLayers, terrainCoverage } = require("../src/domain/terrain-coverage.ts");
const { sampleMissionTerrainElevation } = require("../src/features/scene/mapspace-terrain-provider.ts");
const {
  loadCoverageTerrain,
  saveCoverageTerrain,
} = require("../src/features/library/database/world-map-data-store.ts");

const layer = {
  center: { lat: 0, lon: 0 },
  widthM: 1000,
  coverageRadiusM: 500,
  bbox: [-0.005, -0.005, 0.005, 0.005],
  sourceResolutionM: 30,
  sourceFileName: "gedtm30-fixture.tif",
  horizontalReference: "EPSG:4326",
  verticalReference: "EPSG:3855 (EGM2008)",
  gridSize: 3,
  baseElevationM: 50,
  elevationsM: [10, 10, 10, 5, 5, 5, -5, -5, -5],
};
const mission = { terrainLayer: layer, origin: { lat: 0, lng: 0 }, waypoints: [], areas: [] };

test("coverage applies only to picked terrain and includes the radius boundary", () => {
  assert.equal(terrainCoverage({ ...mission, terrainLayer: undefined }), null);
  assert.equal(terrainCoverage({ ...mission, waypoints: [{ x: 500, y: 500 }] }).exceeded, false);
  assert.equal(terrainCoverage({ ...mission, waypoints: [{ x: 501, y: 0 }] }).exceeded, true);
  assert.equal(terrainCoverage({ ...mission, waypoints: [{ x: 0, y: -501 }] }).exceeded, true);
});

test("coverage includes Exclusion polygon corners and cylinder perimeter", () => {
  const polygon = {
    id: "p",
    points: [
      { x: 0, y: 0 },
      { x: 500, y: 0 },
      { x: 0, y: 500 },
    ],
  };
  assert.equal(terrainCoverage({ ...mission, avoids: [polygon] }).exceeded, false);
  assert.equal(
    terrainCoverage({ ...mission, avoids: [{ ...polygon, points: [...polygon.points, { x: 501, y: 0 }] }] }).exceeded,
    true,
  );
  const cylinder = { id: "c", shape: "cylinder", points: [], center: { x: 490, y: 0 }, radiusM: 20 };
  assert.equal(terrainCoverage({ ...mission, avoids: [cylinder] }).exceeded, true);
  assert.equal(terrainCoverage({ ...mission, avoids: [{ ...cylinder, center: { x: 400, y: 0 } }] }).exceeded, false);
});

test("coverage tracks the geographic center after an origin change and includes scan lines", () => {
  const shifted = { ...mission, origin: { lat: 0, lng: 0.01 } };
  assert.equal(terrainCoverage({ ...shifted, waypoints: [{ x: -1113.2, y: 0 }] }).exceeded, false);
  assert.equal(terrainCoverage({ ...shifted, areas: [{ points: [], scanLines: [[{ x: 0, y: 0 }]] }] }).exceeded, true);
});

test("cached terrain restoration preserves saved origin and local geometry", () => {
  const saved = { ...mission, origin: { lat: 1, lng: 2 }, waypoints: [{ x: 120, y: -45 }] };
  const restored = restoreMissionWorldLayers(saved, { terrainLayer: layer, preserveOrigin: true });
  assert.deepEqual(restored.origin, saved.origin);
  assert.deepEqual(restored.waypoints, saved.waypoints);
  assert.equal(restored.terrainLayer, layer);
});

test("validated 2D origin wins during layer attachment while legacy and 3D origins keep existing behavior", () => {
  const world2d = { ...mission, worldType: "2D", origin: { lat: 12, lng: 34 } };
  const world2dRestored = restoreMissionWorldLayers(world2d, { terrainLayer: layer, preserveOrigin: false });
  assert.deepEqual(world2dRestored.origin, world2d.origin);

  const libraryOrigin = { lat: 22, lng: 33 };
  const restoredFromLibrary = restoreMissionWorldLayers(
    { ...mission, worldType: "2D", origin: undefined },
    { terrainLayer: layer, libraryOrigin, preserveOrigin: false },
  );
  assert.deepEqual(restoredFromLibrary.origin, libraryOrigin);

  const sceneCenter = { lat: 8, lon: 9 };
  const restoredFromLegacyScene = restoreMissionWorldLayers(
    { ...mission, worldType: "2D", origin: undefined },
    {
      mapSceneLayer: { center: sceneCenter },
      libraryOrigin: { lat: 95, lng: 200 },
      preserveOrigin: false,
    },
  );
  assert.deepEqual(restoredFromLegacyScene.origin, { lat: 8, lng: 9 });

  const snapshotSceneCenter = { lat: -4, lon: 17 };
  const restoredFromSnapshotScene = restoreMissionWorldLayers(
    { ...mission, worldType: "2D", origin: undefined, mapSceneLayer: { center: snapshotSceneCenter } },
    { preserveOrigin: false },
  );
  assert.deepEqual(restoredFromSnapshotScene.origin, { lat: -4, lng: 17 });

  const legacy = { ...mission, worldType: "2D", origin: { lat: 95, lng: 200 } };
  const legacyRestored = restoreMissionWorldLayers(legacy, { terrainLayer: layer, preserveOrigin: false });
  assert.deepEqual(legacyRestored.origin, { lat: 0, lng: 0 });

  const world3d = { ...mission, worldType: "3D", origin: { lat: 12, lng: 34 } };
  const world3dRestored = restoreMissionWorldLayers(world3d, { terrainLayer: layer, preserveOrigin: false });
  assert.deepEqual(world3dRestored.origin, { lat: 0, lng: 0 });
});

test("coverage cache stores the grid by ID and reports a missing local cache", async (t) => {
  const previousIndexedDb = global.indexedDB;
  t.after(() => {
    if (previousIndexedDb === undefined) delete global.indexedDB;
    else global.indexedDB = previousIndexedDb;
  });
  const records = new Map();
  let created = false;
  const request = (result, transaction) => {
    const req = {};
    setTimeout(() => {
      req.result = result();
      req.onsuccess?.();
      transaction?.oncomplete?.();
    }, 0);
    return req;
  };
  global.indexedDB = {
    open: () => {
      const req = {};
      const database = {
        objectStoreNames: { contains: () => created },
        createObjectStore: () => {
          created = true;
        },
        transaction: () => {
          const transaction = {};
          transaction.objectStore = () => ({
            put: (record) => request(() => records.set(record.id, record), transaction),
            get: (id) => request(() => records.get(id), transaction),
          });
          return transaction;
        },
      };
      setTimeout(() => {
        req.result = database;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      }, 0);
      return req;
    },
  };
  await saveCoverageTerrain(layer);
  const restored = await loadCoverageTerrain(layer.sourceFileName);
  assert.equal(restored.sourceFileName, layer.sourceFileName);
  assert.equal(restored.coverageRadiusM, 500);
  assert.deepEqual(restored.elevationsM, layer.elevationsM);
  await assert.rejects(loadCoverageTerrain("gedtm30-missing.tif"), /Terrain unavailable on this device/);
});

test("Library localStorage persists the coverage ID without embedding the grid", (t) => {
  const previousStorage = Object.getOwnPropertyDescriptor(global, "localStorage");
  const values = new Map();
  global.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  t.after(() => {
    if (previousStorage) Object.defineProperty(global, "localStorage", previousStorage);
    else delete global.localStorage;
  });

  const {
    DB_KEY,
    loadProjects,
    saveProjects,
    findMissionRecord,
  } = require("../src/features/library/database/store.ts");
  const mission = {
    id: "coverage-persist-check",
    name: "Coverage persist check",
    updatedAt: new Date().toISOString(),
    starred: false,
    shared: false,
    viewOnly: false,
    world: "Blank space",
    worldType: "2D",
    vehicle: "Test drone",
    droneId: "test-drone",
    coverageTerrainId: layer.sourceFileName,
  };
  assert.equal(saveProjects([{ id: "coverage-project", name: "Coverage", missions: [mission] }]), true);
  const serialized = JSON.parse(values.get(DB_KEY));
  const serializedMission = serialized.projects[0].missions.find((item) => item.id === mission.id);
  assert.equal(serializedMission.coverageTerrainId, layer.sourceFileName);
  assert.equal(Object.hasOwn(serializedMission, "terrainLayer"), false);
  const restored = findMissionRecord(loadProjects(), mission.id);
  assert.equal(restored?.mission.coverageTerrainId, layer.sourceFileName);
});

test("Library stores validated World 2D origins and drops invalid optional origins without losing missions", (t) => {
  const previousStorage = Object.getOwnPropertyDescriptor(global, "localStorage");
  const values = new Map();
  global.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  t.after(() => {
    if (previousStorage) Object.defineProperty(global, "localStorage", previousStorage);
    else delete global.localStorage;
  });

  const {
    DB_KEY,
    loadProjects,
    saveMissionSnapshot,
    saveProjects,
    findMissionRecord,
  } = require("../src/features/library/database/store.ts");
  const base = {
    id: "origin-persist-check",
    name: "Origin persist check",
    updatedAt: new Date().toISOString(),
    starred: false,
    shared: false,
    viewOnly: false,
    world: "Blank space",
    worldType: "2D",
    vehicle: "Test drone",
    droneId: "test-drone",
  };
  const validOrigin = { lat: 10, lng: 20, attribution: { label: "Search", href: "https://example.test" } };
  const invalidOrigin = { lat: 95, lng: 20 };
  assert.equal(
    saveProjects([
      {
        id: "origin-project",
        name: "Origin",
        missions: [
          { ...base, origin: validOrigin },
          { ...base, id: "invalid-origin-check", origin: invalidOrigin },
        ],
      },
    ]),
    true,
  );
  const serialized = JSON.parse(values.get(DB_KEY));
  const persisted = serialized.projects[0].missions;
  assert.deepEqual(persisted.find((item) => item.id === base.id).origin, validOrigin);
  assert.equal(
    Object.hasOwn(
      persisted.find((item) => item.id === "invalid-origin-check"),
      "origin",
    ),
    false,
  );
  assert.ok(findMissionRecord(loadProjects(), "invalid-origin-check"));

  const snapshotOrigin = { lat: -12, lng: 44 };
  assert.equal(
    saveMissionSnapshot(base.id, JSON.stringify({ worldType: "2D", origin: snapshotOrigin }), { name: base.name }),
    true,
  );
  assert.deepEqual(findMissionRecord(loadProjects(), base.id)?.mission.origin, snapshotOrigin);
});

test("Cesium sampling adds the base once and reads the north row first", () => {
  const rad = (angle) => (angle * Math.PI) / 180;
  const cesium = {
    Math: { toRadians: rad },
    Rectangle: { fromDegrees: (w, s, e, n) => ({ west: rad(w), south: rad(s), east: rad(e), north: rad(n) }) },
  };
  assert.equal(sampleMissionTerrainElevation(cesium, layer, 0, 0), 55);
  assert.equal(sampleMissionTerrainElevation(cesium, layer, 0, 0.0025), 57.5);
});
