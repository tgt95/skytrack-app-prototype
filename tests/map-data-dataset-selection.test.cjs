const test = require("node:test");
const assert = require("node:assert/strict");

const {
  resolveMapDataDatasetSelection,
} = require("../src/features/library/create-wizard/map-data-dataset-selection.ts");

function parseScene(content) {
  const value = JSON.parse(content);
  return value.features ? { id: value.id } : null;
}

function parseTerrain(content, name) {
  const value = JSON.parse(content);
  return value.terrain ? { sourceFileName: name } : null;
}

test("saved dataset combines the selected scene with shared terrain from another file", () => {
  const files = [
    {
      id: "buildings",
      name: "buildings.geojson",
      type: "scene",
      content: JSON.stringify({ features: true, id: "building-layer" }),
    },
    {
      id: "terrain",
      name: "surface.tif",
      type: "boundary",
      content: JSON.stringify({ terrain: true }),
    },
    {
      id: "boundary",
      name: "boundary.geojson",
      type: "boundary",
      content: JSON.stringify({ features: true, id: "boundary" }),
    },
  ];

  const selection = resolveMapDataDatasetSelection(files, parseScene, parseTerrain, null);

  assert.deepEqual(
    selection.sceneFiles.map((file) => file.id),
    ["buildings"],
  );
  assert.equal(selection.sceneFile.id, "buildings");
  assert.deepEqual(selection.layer, { id: "building-layer" });
  assert.deepEqual(selection.terrain, { sourceFileName: "surface.tif" });
  assert.deepEqual(selection.datasetTerrain, selection.terrain);
  assert.equal(selection.sceneTerrain, null);
});

test("saved dataset without terrain retains separately selected elevation", () => {
  const retainedTerrain = { sourceFileName: "existing.tif" };
  const files = [
    {
      id: "buildings",
      name: "buildings.geojson",
      type: "scene",
      content: JSON.stringify({ features: true, id: "building-layer" }),
    },
  ];

  const selection = resolveMapDataDatasetSelection(files, parseScene, parseTerrain, retainedTerrain);

  assert.equal(selection.datasetTerrain, null);
  assert.equal(selection.terrain, retainedTerrain);
});

test("terrain embedded in a feature scene stays associated with that scene", () => {
  const files = [
    {
      id: "scene",
      name: "combined.json",
      type: "scene",
      content: JSON.stringify({
        features: true,
        terrain: true,
        id: "combined-layer",
      }),
    },
  ];

  const selection = resolveMapDataDatasetSelection(files, parseScene, parseTerrain, null);

  assert.equal(selection.sceneFile.id, "scene");
  assert.deepEqual(selection.layer, { id: "combined-layer" });
  assert.deepEqual(selection.terrain, {
    sourceFileName: "combined.json",
  });
  assert.deepEqual(selection.sceneTerrain, selection.terrain);
  assert.equal(selection.datasetTerrain, null);
});

test("selected scene DEM takes precedence over shared dataset DEM", () => {
  const files = [
    {
      id: "scene-a",
      name: "scene-a.json",
      type: "scene",
      content: JSON.stringify({ features: true, terrain: true, id: "scene-a-layer" }),
    },
    {
      id: "shared-dem",
      name: "shared-terrain.tif",
      type: "boundary",
      content: JSON.stringify({ terrain: true }),
    },
  ];

  const selection = resolveMapDataDatasetSelection(files, parseScene, parseTerrain, null, "scene-a");

  assert.equal(selection.sceneFile.id, "scene-a");
  assert.deepEqual(selection.sceneTerrain, { sourceFileName: "scene-a.json" });
  assert.deepEqual(selection.terrain, { sourceFileName: "scene-a.json" });
  assert.deepEqual(selection.datasetTerrain, { sourceFileName: "shared-terrain.tif" });
});

test("selected second scene uses only its own DEM before the shared dataset DEM", () => {
  const files = [
    {
      id: "scene-a",
      name: "scene-a.json",
      type: "scene",
      content: JSON.stringify({ features: true, terrain: true, id: "scene-a-layer" }),
    },
    {
      id: "scene-b",
      name: "scene-b.json",
      type: "scene",
      content: JSON.stringify({ features: true, terrain: true, id: "scene-b-layer" }),
    },
    {
      id: "shared-dem",
      name: "shared-terrain.tif",
      type: "boundary",
      content: JSON.stringify({ terrain: true }),
    },
  ];

  const selection = resolveMapDataDatasetSelection(files, parseScene, parseTerrain, null, "scene-b");

  assert.equal(selection.sceneFile.id, "scene-b");
  assert.equal(selection.layer.id, "scene-b-layer");
  assert.deepEqual(selection.sceneTerrain, { sourceFileName: "scene-b.json" });
  assert.deepEqual(selection.terrain, selection.sceneTerrain);
  assert.deepEqual(selection.datasetTerrain, { sourceFileName: "shared-terrain.tif" });
});

test("selected scene never inherits another scene's terrain", () => {
  const files = [
    {
      id: "scene-a",
      name: "scene-a.json",
      type: "scene",
      content: JSON.stringify({ features: true, terrain: true, id: "a" }),
    },
    {
      id: "scene-b",
      name: "scene-b.json",
      type: "scene",
      content: JSON.stringify({ features: true, id: "b" }),
    },
  ];
  const retainedTerrain = { sourceFileName: "independent.tif" };

  const selection = resolveMapDataDatasetSelection(files, parseScene, parseTerrain, retainedTerrain, "scene-b");

  assert.deepEqual(
    selection.sceneFiles.map((file) => file.id),
    ["scene-a", "scene-b"],
  );
  assert.equal(selection.sceneFile.id, "scene-b");
  assert.deepEqual(selection.layer, { id: "b" });
  assert.equal(selection.sceneTerrain, null);
  assert.equal(selection.datasetTerrain, null);
  assert.equal(selection.terrain, retainedTerrain);
});

test("dataset without map features or terrain is rejected", () => {
  assert.throws(
    () => resolveMapDataDatasetSelection([], parseScene, parseTerrain, null),
    /no supported map feature layer/,
  );
});

test("terrain-only datasets and stale scene ids keep actionable resolver errors", () => {
  assert.throws(
    () =>
      resolveMapDataDatasetSelection(
        [{ id: "terrain", name: "terrain.json", type: "boundary", content: '{"terrain":true}' }],
        parseScene,
        parseTerrain,
        null,
      ),
    /no supported map feature layer/,
  );
  assert.throws(
    () =>
      resolveMapDataDatasetSelection(
        [{ id: "scene", name: "scene.json", type: "scene", content: '{"features":true}' }],
        parseScene,
        parseTerrain,
        null,
        "removed-scene",
      ),
    /scene is no longer available/,
  );
});
