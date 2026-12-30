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
  if (request.startsWith("./use-world-2d-wizard")) return originalLoad.call(this, request, parent, isMain);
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
Module._load = originalLoad;

test("create wizard keeps orchestration in the parent and delegates its views", () => {
  const parent = read("create-wizard.tsx");
  const hook = read("create-wizard/use-world-2d-wizard.ts");
  const world = read("create-wizard/world-step.tsx");

  for (const step of ["GeneralStep", "WorldStep", "DroneStep"]) {
    assert.match(parent, new RegExp(`<${step}\\b`));
  }

  for (const contract of [
    "const [step, setStep]",
    "const [title, setTitle]",
    "const [projectId, setProjectId]",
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

  assert.equal((parent.match(/useWorld2DWizard\(/g) ?? []).length, 1);
  assert.match(parent, /world2D=\{world2D\}/);
  assert.match(hook, /importMode: boolean/);
  assert.match(hook, /const \[draft, setDraft\] = useState<World2DDraft>/);
  assert.doesNotMatch(world, /useState<World2DDraft>|resolveMapDataDatasetSelection/);
  assert.doesNotMatch(parent, /<FieldControl\b|<RadioGroup\b|<MissionThumbnail\b/);
});

test("wizard step views preserve the labels, empty states, and test hooks", () => {
  const general = read("create-wizard/general-step.tsx");
  const world = read("create-wizard/world-step.tsx");
  const elevation = read("create-wizard/world-step-elevation.tsx");
  const terrain = read("create-wizard/world-step-terrain.tsx");
  const mapDataset = read("create-wizard/world-step-map-dataset.tsx");
  const world3d = read("create-wizard/world-step-world-3d.tsx");
  const worldImport = fs.readFileSync(path.join(libraryDirectory, "worlds/world-import-dialog.tsx"), "utf8");
  const drone = read("create-wizard/drone-step.tsx");

  assert.match(general, /Mission name/);
  assert.match(general, /ms-wizard-project-label/);
  assert.match(general, /event\.key === "Enter"/);

  for (const hook of ["ms-wizard-mode-tabs", "ms-wizard-toggle"]) {
    assert.ok(world.includes(hook), `World step should preserve ${hook}`);
  }
  assert.match(terrain, /<Dropzone/);
  assert.match(elevation, /Gedtm30TerrainSelection/);
  assert.ok(world3d.includes("Import world"), "3D World view should preserve Import world");
  assert.ok(worldImport.includes("Import world"), "World import dialog should preserve Import world");

  for (const hook of ["ms-wizard-drone-label", "Add a Drone profile"]) {
    assert.ok(drone.includes(hook), `Drone step should preserve ${hook}`);
  }
  assert.doesNotMatch(drone, /Firmware not specified/);

  assert.match(terrain, /ChoiceGroup/);
  assert.match(terrain, /ChoiceButton/);
  assert.match(terrain, /Dropzone/);
  assert.match(terrain, /Gedtm30Attribution/);
  assert.match(terrain, /Elevation is included with the selected map dataset\./);
  assert.match(terrain, /Use a flat ground surface\./);
  assert.match(terrain, /View coverage/);
  assert.match(elevation, /Update terrain/);
  assert.match(elevation, /Gedtm30Attribution/);
  assert.match(elevation, /Coverage radius/);
  assert.match(mapDataset, /AppSelect/);
  assert.match(mapDataset, /Collapsible/);
  assert.match(mapDataset, /triggerTestId="ms-wizard-dataset-select"/);
  assert.match(mapDataset, /data-testid="ms-wizard-import-map-data"[\s\S]*?Import map data/);
  assert.match(mapDataset, /variant="secondary"/);
  assert.match(mapDataset, />\s*Remove\s*<\/Button>/);
});

test("terrain Dropzone remains separate from the 3D World GLB picker", () => {
  const world = read("create-wizard/world-step.tsx");
  const world2D = read("create-wizard/world-2d-panel.tsx");
  const hook = read("create-wizard/use-world-2d-wizard.ts");
  const elevation = read("create-wizard/world-step-elevation.tsx");
  const terrain = read("create-wizard/world-step-terrain.tsx");
  const worldImport = fs.readFileSync(path.join(libraryDirectory, "worlds/world-import-dialog.tsx"), "utf8");
  const mapImportPanel = read("dialogs/map-data-import-panel.tsx");

  assert.match(terrain, /import\s*\{\s*Dropzone\s*\}\s*from\s*["']skytrack-ui\/dropzone["']/);
  assert.ok(terrain.includes("Choose elevation file"));
  assert.ok(terrain.includes("multiple={false}"));
  assert.match(world2D, /<WorldStepTerrain[\s\S]*?onIndependentTerrainChange=/);
  assert.match(terrain, /inspectMapDataFile\(file\)/);
  assert.match(terrain, /inspected\.terrain/);
  assert.ok(hook.includes("resolveMapDataDatasetSelection"));
  assert.doesNotMatch(elevation, /terrainInputRef/);
  assert.match(worldImport, /accept=["']\.glb,model\/gltf-binary["']/);
  assert.match(world, /<WorldImportDialog[\s\S]*?persistWorld=\{persistWorld\}/);
  assert.match(world, /<World2DPanel\b/);
  assert.match(world2D, /<Separator\s*\/>/);
  assert.match(world2D, /embeddedSplit/);
  assert.match(
    world2D,
    /<Dialog[\s\S]*?data-testid="ms-map-data-import-dialog"[\s\S]*?<MapDataImportPanel[\s\S]*?showMapPreview=\{true\}[\s\S]*?embedded=\{false\}/,
  );
  assert.match(world2D, /\[data-testid="ms-wizard-dataset-select"\]/);
  assert.match(worldImport, /importWorld\(file, name\.trim\(\),/);
  assert.match(mapImportPanel, /accept=["'][^"']*\.geojson[^"']*\.gpkg[^"']*\.tif[^"']*\.tiff/);
  assert.match(mapImportPanel, /Include at least one map feature file/);
  assert.match(mapImportPanel, /Enter a Dataset name\./);
  assert.match(mapImportPanel, /bg-card-nested/);
  assert.match(mapImportPanel, /<FieldError match=\{true\} role="alert">[\s\S]*?\{fileError\}/);
  assert.match(mapImportPanel, /filesRef/);
  assert.doesNotMatch(mapImportPanel, /<Badge[^>]*rounded-\(--radius\)/);
});

test("World 2D keeps one map surface mounted through dataset import and restores its viewport on cancel", () => {
  const world = read("create-wizard/world-step.tsx");
  const world2D = read("create-wizard/world-2d-panel.tsx");
  const hook = read("create-wizard/use-world-2d-wizard.ts");
  const parent = read("create-wizard.tsx");
  assert.match(world, /<World2DPanel\b/);
  assert.match(world2D, /<WorldOriginMapPicker[\s\S]*?viewportRestore=\{viewportRestore\}/);
  assert.match(world2D, /<Dialog[\s\S]*?open=\{importOpen\}[\s\S]*?data-testid="ms-map-data-import-dialog"/);
  assert.match(world2D, /<MapDataImportPanel[\s\S]*?showMapPreview=\{true\}[\s\S]*?embedded=\{false\}/);
  assert.match(world2D, /disabled=\{!importActions\?\.canImport \|\| importActions\.importing\}/);
  assert.match(world2D, /onClick=\{\(\) => void importActions\?\.submit\(\)\}/);
  assert.match(world2D, /focusImportTrigger\(\)/);
  assert.match(world2D, /completeImport\(dataset\)\.then\(focusDatasetControl\)/);
  assert.match(hook, /importSnapshotRef\.current = draftRef\.current/);
  assert.match(world2D, /disabled=\{draft\.datasetPending \|\| importOpen\}/);
  assert.match(
    world2D,
    /className="grid min-w-0 grid-cols-1 gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-\[minmax\(0,55fr\)_minmax\(0,45fr\)\] lg:gap-5"/,
  );
  assert.doesNotMatch(parent, /importActions/);
});

test("World 2D submits one resolved terrain source and keeps origin provenance separate from map context", () => {
  const hook = read("create-wizard/use-world-2d-wizard.ts");
  const parent = read("create-wizard.tsx");
  const projects = read("workspace/use-library-projects.ts");
  assert.match(hook, /type OriginProvenance = "unselected" \| "map-context" \| "user-selected"/);
  assert.match(hook, /current\.originProvenance === "user-selected"/);
  assert.match(parent, /let activeTerrain: World2DActiveTerrain \| null/);
  assert.match(parent, /activeTerrain\?\.source === "map-dem" \|\| activeTerrain\?\.source === "upload"/);
  assert.match(parent, /activeTerrain\?\.source === "gedtm30"/);
  assert.match(parent, /worldType === "2D" && world2D\.draft\.origin/);
  assert.match(parent, /worldType === "2D" && world2D\.draft\.mapSceneLayer/);
  assert.match(parent, /worldType === "3D" && worldId/);
  assert.match(parent, /if \(!canNext \|\| !selectedDrone \|\| !canLeaveWorld\) return/);
  assert.match(parent, /closest\('\[data-testid="world-step-location"\]'\)/);
  assert.match(parent, /if \(canLeaveWorld\) setStep\(3\)/);
  assert.match(hook, /savedImportDatasetRef\.current = dataset/);
  assert.match(hook, /saved\?\.id === draftRef\.current\.mapDatasetId/);
  assert.doesNotMatch(hook, /onImportMapData/);
  assert.match(projects, /result\.worldType === "2D" && result\.origin/);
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
  const terrain = read("create-wizard/world-step-terrain.tsx");
  const elevation = read("create-wizard/world-step-elevation.tsx");
  assert.match(terrain, /selectedMapDem \? \([\s\S]*?Elevation is included with the selected map dataset\./);
  assert.match(terrain, /<Gedtm30TerrainSelection[\s\S]*?disabled=\{disabled \|\| Boolean\(selectedMapDem\)\}/);
  assert.match(elevation, /disabled \|\| !origin \|\| !isValidWorld2DOrigin\(origin\)/);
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
