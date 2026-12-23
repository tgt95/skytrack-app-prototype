const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const libraryDirectory = path.resolve(__dirname, "../src/features/library");
const read = (relativePath) => fs.readFileSync(path.join(libraryDirectory, relativePath), "utf8");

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
