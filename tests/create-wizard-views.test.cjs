const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const libraryDirectory = path.resolve(__dirname, "../src/features/library");
const read = (relativePath) => fs.readFileSync(path.join(libraryDirectory, relativePath), "utf8");

const originalLoad = Module._load;
require.extensions[".tsx"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};
Module._load = function (request, parent, isMain) {
  if (request === "react" || request === "react/jsx-runtime") return originalLoad.call(this, request, parent, isMain);
  if (request.startsWith("node:")) return originalLoad.call(this, request, parent, isMain);
  if (request.startsWith("../src/features/library/create-wizard/"))
    return originalLoad.call(this, request, parent, isMain);
  return {};
};
const {
  canUseGedtm30ForMapData,
  isCurrentMapDatasetLoad,
  resolveSelectedMapDataTerrain,
  selectCoverageTerrainWhenAllowed,
} = require("../src/features/library/create-wizard/world-step.tsx");
const { canPrepareGedtm30 } = require("../src/features/library/create-wizard/world-step-coverage.tsx");
Module._load = originalLoad;

test("create wizard keeps orchestration in the parent and delegates its views", () => {
  const parent = read("create-wizard.tsx");

  for (const step of ["GeneralStep", "WorldStep", "DroneStep"]) {
    assert.match(parent, new RegExp(`<${step}\\b`));
  }

  for (const contract of [
    "const [step, setStep]",
    "const [title, setTitle]",
    "const [projectId, setProjectId]",
    "const [worldType, setWorldType]",
    "const [worldId, setWorldId]",
    "const [droneId, setDroneId]",
    "const canNext =",
    "const canLeaveWorld =",
    "const pickWorldType =",
    "const selectWorld =",
    "const doCreate =",
  ]) {
    assert.ok(parent.includes(contract), `parent should keep ${contract}`);
  }

  assert.doesNotMatch(parent, /<FieldControl\b|<RadioGroup\b|<MissionThumbnail\b/);
});

test("wizard step views preserve the labels, empty states, and test hooks", () => {
  const general = read("create-wizard/general-step.tsx");
  const world = read("create-wizard/world-step.tsx");
  const elevation = read("create-wizard/world-step-elevation.tsx");
  const world3d = read("create-wizard/world-step-world-3d.tsx");
  const worldImport = fs.readFileSync(path.join(libraryDirectory, "worlds/world-import-dialog.tsx"), "utf8");
  const drone = read("create-wizard/drone-step.tsx");

  assert.match(general, /Mission name/);
  assert.match(general, /ms-wizard-project-label/);
  assert.match(general, /event\.key === "Enter"/);

  for (const hook of ["ms-wizard-mode-tabs", "ms-wizard-toggle"]) {
    assert.ok(world.includes(hook), `World step should preserve ${hook}`);
  }
  for (const hook of ["ms-wizard-dropzone", "ms-wizard-filebtn"]) {
    assert.ok(elevation.includes(hook), `Elevation view should preserve ${hook}`);
  }
  assert.ok(world3d.includes("Import world"), "3D World view should preserve Import world");
  assert.ok(worldImport.includes("Import world"), "World import dialog should preserve Import world");

  for (const hook of ["ms-wizard-drone-label", "Add a Drone profile"]) {
    assert.ok(drone.includes(hook), `Drone step should preserve ${hook}`);
  }
  assert.doesNotMatch(drone, /Firmware not specified/);
});

test("terrain Dropzone remains separate from the 3D World GLB picker", () => {
  const world = read("create-wizard/world-step.tsx");
  const elevation = read("create-wizard/world-step-elevation.tsx");
  const worldImport = fs.readFileSync(path.join(libraryDirectory, "worlds/world-import-dialog.tsx"), "utf8");
  const importDrawer = read("dialogs/map-data-import-drawer.tsx");

  assert.match(elevation, /import\s*\{\s*Dropzone\s*\}\s*from\s*["']skytrack-ui\/dropzone["']/);
  assert.match(elevation, /data-testid=["']ms-wizard-filebtn["']/);
  assert.ok(elevation.includes("Choose elevation file"));
  assert.ok(elevation.includes("multiple={false}"));
  assert.match(
    world,
    /const selectElevationFiles = async \(files: File\[\]\) => \{[\s\S]*?inspectMapDataFile\(file\)[\s\S]*?parsed\.sceneLayer \?\? mapSceneLayer/,
  );
  assert.ok(world.includes("resolveMapDataDatasetSelection"));
  assert.doesNotMatch(elevation, /terrainInputRef/);
  assert.match(worldImport, /accept=["']\.glb,model\/gltf-binary["']/);
  assert.match(world, /<WorldImportDialog[\s\S]*?persistWorld=\{persistWorld\}/);
  assert.match(worldImport, /importWorld\(file, name\.trim\(\),/);
  assert.match(importDrawer, /accept=["'][^"']*\.geojson[^"']*\.gpkg[^"']*\.tif[^"']*\.tiff/);
  assert.match(importDrawer, /Include at least one map feature file/);
});

test("the selected scene DEM overrides dataset terrain and scene switches do not retain the prior scene DEM", () => {
  const datasetDem = { sourceFileName: "dataset.tif" };
  const firstSceneDem = { sourceFileName: "scene-one.tif" };
  const secondSceneDem = { sourceFileName: "scene-two.tif" };

  assert.equal(resolveSelectedMapDataTerrain(datasetDem, firstSceneDem), firstSceneDem);
  assert.equal(resolveSelectedMapDataTerrain(datasetDem, secondSceneDem), secondSceneDem);
  assert.equal(resolveSelectedMapDataTerrain(datasetDem, null), datasetDem);
  assert.equal(resolveSelectedMapDataTerrain(null, secondSceneDem), secondSceneDem);
  assert.equal(resolveSelectedMapDataTerrain(null, null), null);
});

test("a map-data DEM blocks GEDTM30 requests and prevents prepared terrain callbacks", () => {
  const selectedSceneDem = { sourceFileName: "scene-dem.tif" };
  const preparedCoverage = { sourceFileName: "gedtm30-ready.tif" };
  const selected = [];

  assert.equal(canUseGedtm30ForMapData(false, selectedSceneDem), false);
  assert.equal(canPrepareGedtm30(true, false, true, "gedtm30"), false);
  assert.equal(canPrepareGedtm30(true, true, false, "gedtm30"), false);
  assert.equal(canPrepareGedtm30(true, false, false, "existing"), false);
  assert.equal(canPrepareGedtm30(true, false, false, "gedtm30"), true);
  assert.equal(
    selectCoverageTerrainWhenAllowed(false, selectedSceneDem, preparedCoverage, (layer) => selected.push(layer)),
    false,
  );
  assert.deepEqual(selected, []);

  assert.equal(
    selectCoverageTerrainWhenAllowed(false, null, preparedCoverage, (layer) => selected.push(layer)),
    true,
  );
  assert.deepEqual(selected, [preparedCoverage]);
});

test("only the latest map dataset or scene load generation can apply", () => {
  const firstRequest = 1;
  const secondRequest = 2;
  const activeGeneration = secondRequest;

  assert.equal(isCurrentMapDatasetLoad(firstRequest, activeGeneration), false);
  assert.equal(isCurrentMapDatasetLoad(secondRequest, activeGeneration), true);
});
