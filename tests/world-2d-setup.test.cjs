const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

require.extensions[".tsx"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts
    .transpileModule(source, {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
      fileName: filename,
    })
    .outputText.replace(/\bimport\.meta\.env\b/g, "({})");
  module._compile(output, filename);
};

const {
  isCurrentWorld2DGeneration,
  isWorld2DNextEligible,
  resolveWorld2DOrigin,
  resolveWorld2DTerrainState,
  restoreWorld2DOrigin,
  sampleWorld2DTerrainAtOrigin,
  validateWorld2DCoordinateDrafts,
} = require("../src/domain/world-2d-setup.ts");
const {
  resolveMapDataDatasetSelection,
} = require("../src/features/library/create-wizard/map-data-dataset-selection.ts");
const { Gedtm30Attribution } = require("../src/features/library/create-wizard/world-step-elevation.tsx");
const {
  WorldStepLocation,
  validateWorldStepLocationOrigin,
} = require("../src/features/library/create-wizard/world-step-location.tsx");
const { WorldStepTerrain } = require("../src/features/library/create-wizard/world-step-terrain.tsx");

const origin = { lat: 1, lng: 2 };

test("WorldStepLocation renders real FieldError alerts for invalid controlled coordinates", () => {
  const markup = renderToStaticMarkup(
    React.createElement(WorldStepLocation, {
      origin: { lat: 90, lng: 200 },
      onOriginChange: () => {},
      onValidityChange: () => {},
    }),
  );

  assert.match(markup, /role="alert"/);
  assert.match(markup, /Latitude must be between -85 and 85\./);
  assert.match(markup, /Longitude must be between -180 and 180\./);
  assert.equal((markup.match(/role="alert"/g) ?? []).length, 2);
});

test("WorldStepLocation validation helper returns errors only for invalid origins", () => {
  const invalid = validateWorldStepLocationOrigin({ lat: 90, lng: 200 });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.lat);
  assert.ok(invalid.errors.lng);

  const valid = validateWorldStepLocationOrigin({ lat: 34.05, lng: -118.25 });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test("GEDTM30 attribution renders provider, version, license, and source links", () => {
  const markup = renderToStaticMarkup(React.createElement(Gedtm30Attribution));

  assert.match(markup, /Ho &amp; Hengl/);
  assert.match(markup, /GEDTM30 v20250611/);
  assert.match(markup, /CC BY 4\.0/);
  assert.match(markup, /href="https:\/\/doi\.org\/10\.5281\/zenodo\.15689805"/);
  assert.match(markup, /href="https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"/);
});

test("terrain source messages render without orphan FieldRoot context and ChoiceGroup stays controlled", () => {
  const baseProps = {
    active: true,
    disabled: false,
    origin: null,
    selectedMapDem: null,
    independentTerrain: { source: "none" },
    radiusM: 2000,
    onSourceChoiceChange: () => {},
    onIndependentTerrainChange: () => {},
    onRadiusMChange: () => {},
    onPendingChange: () => {},
  };
  const flatMarkup = renderToStaticMarkup(
    React.createElement(WorldStepTerrain, { ...baseProps, sourceChoice: "flat" }),
  );
  assert.match(flatMarkup, /Use a flat ground surface\./);

  const gedtmMarkup = renderToStaticMarkup(
    React.createElement(WorldStepTerrain, { ...baseProps, sourceChoice: "gedtm30" }),
  );
  assert.match(gedtmMarkup, /Select a location before preparing terrain\./);

  const terrainSource = fs.readFileSync(
    path.resolve(__dirname, "../src/features/library/create-wizard/world-step-terrain.tsx"),
    "utf8",
  );
  assert.match(terrainSource, /<ChoiceGroup[\s\S]*?value=\{sourceChoice\}/);
  assert.doesNotMatch(terrainSource, /value=\{sourceChoice\s*\|\|\s*undefined\}/);

  for (const filename of ["world-step-terrain.tsx", "world-step-elevation.tsx"]) {
    const source = fs.readFileSync(
      path.resolve(__dirname, `../src/features/library/create-wizard/${filename}`),
      "utf8",
    );
    const file = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const orphanFields = [];
    const visit = (node, insideFieldRoot = false) => {
      if (ts.isJsxElement(node)) {
        const name = node.openingElement.tagName.getText(file);
        const isFieldRoot = name === "FieldRoot";
        if (/^Field(?:Description|Error|Label)$/.test(name) && !insideFieldRoot) orphanFields.push(name);
        node.children.forEach((child) => visit(child, insideFieldRoot || isFieldRoot));
        return;
      }
      if (ts.isJsxSelfClosingElement(node)) {
        const name = node.tagName.getText(file);
        if (/^Field(?:Description|Error|Label)$/.test(name) && !insideFieldRoot) orphanFields.push(name);
        return;
      }
      ts.forEachChild(node, (child) => visit(child, insideFieldRoot));
    };
    visit(file);
    assert.deepEqual(orphanFields, [], `${filename} has orphan field components`);
  }
});

test("malformed selected scene JSON throws and the wizard catches selection failures", () => {
  assert.throws(
    () =>
      resolveMapDataDatasetSelection(
        [{ id: "broken", name: "broken.json", type: "scene", content: "{" }],
        (content) => JSON.parse(content),
        () => null,
        null,
      ),
    SyntaxError,
  );

  const hookPath = path.resolve(__dirname, "../src/features/library/create-wizard/use-world-2d-wizard.ts");
  const hook = fs.readFileSync(hookPath, "utf8");
  const selectScene = hook.slice(
    hook.indexOf("const selectMapScene = useCallback"),
    hook.indexOf("const retryDatasetLoad"),
  );
  assert.match(
    selectScene,
    /try\s*\{[\s\S]*?resolveMapDataDatasetSelection\([\s\S]*?\)\s*;[\s\S]*?\}\s*catch\s*\(caught\)/,
  );
  assert.match(
    selectScene,
    /mapDatasetError: caught instanceof Error \? caught\.message : "Map data could not be loaded\."/,
  );
  assert.match(selectScene, /datasetPending: false/);
});

function terrain(overrides = {}) {
  return {
    sourceFileName: "terrain.tif",
    center: { lat: 1, lon: 2 },
    bbox: [1, 1, 3, 2],
    widthM: 2000,
    gridSize: 2,
    elevationsM: [10, 20, 30, 40],
    baseElevationM: 0,
    horizontalReference: "WGS84",
    verticalReference: "unverified",
    ...overrides,
  };
}

test("coordinate drafts reject empty, partial, non-decimal, non-finite and out-of-range values", () => {
  for (const [lat, lng, fields] of [
    ["", "2", ["lat"]],
    ["1", "", ["lng"]],
    ["-", "2", ["lat"]],
    ["1.", "2", ["lat"]],
    ["1e2", "2", ["lat"]],
    ["NaN", "2", ["lat"]],
    ["86", "181", ["lat", "lng"]],
  ]) {
    const result = validateWorld2DCoordinateDrafts(lat, lng);
    assert.equal(result.valid, false, `${lat}/${lng}`);
    assert.deepEqual(Object.keys(result.errors).sort(), fields.sort());
  }
});

test("coordinate drafts normalize valid WGS84 values to six decimals without negative zero", () => {
  assert.deepEqual(validateWorld2DCoordinateDrafts("-0.0000004", "2.12345678"), {
    valid: true,
    origin: { lat: 0, lng: 2.123457 },
    errors: {},
  });
  assert.deepEqual(validateWorld2DCoordinateDrafts("85", "-180").origin, { lat: 85, lng: -180 });
});

test("origin resolution preserves user selection, then checks selected scene and active DEM", () => {
  const selected = {
    lat: 4.123456,
    lng: -72.5,
    attribution: { label: "Search provider", href: "https://example.test" },
  };
  assert.deepEqual(resolveWorld2DOrigin(selected, { lat: 5, lon: 6 }, { lat: 7, lon: 8 }), selected);
  assert.deepEqual(resolveWorld2DOrigin(null, { lat: 5, lon: 6 }, { lat: 7, lon: 8 }), { lat: 5, lng: 6 });
  assert.deepEqual(resolveWorld2DOrigin(null, null, { lat: 7, lon: 8 }), { lat: 7, lng: 8 });
  assert.deepEqual(resolveWorld2DOrigin(null, null, null), { lat: 34.0511, lng: -117.1645 });
});

test("restore validates unknown origins and converts legacy center lon to canonical lng", () => {
  const saved = { lat: 10, lng: 20, attribution: { label: "Search", href: "https://example.test" } };
  assert.deepEqual(restoreWorld2DOrigin(saved, { lat: 4, lng: 5 }, { lat: 6, lon: 7 }, null), saved);
  assert.deepEqual(restoreWorld2DOrigin({ lat: 95, lng: 20 }, { lat: 4, lng: 5 }, { lat: 6, lon: 7 }, null), {
    lat: 4,
    lng: 5,
  });
  assert.deepEqual(
    restoreWorld2DOrigin(
      { lat: 10, lng: 20, attribution: { label: "Search", href: "http://example.test" } },
      null,
      { lat: 6, lon: 7 },
      null,
    ),
    { lat: 6, lng: 7 },
  );
  assert.deepEqual(restoreWorld2DOrigin("invalid", { lat: -95, lng: 5 }, { lat: 6, lon: 7 }, { lat: 8, lon: 9 }), {
    lat: 6,
    lng: 7,
  });
  assert.deepEqual(restoreWorld2DOrigin(null, null, null, { lat: 8, lon: 9 }), { lat: 8, lng: 9 });
  assert.deepEqual(restoreWorld2DOrigin(null, null, null, null), { lat: 34.0511, lng: -117.1645 });
});

test("terrain samples require covered coordinates and finite grid samples", () => {
  assert.equal(sampleWorld2DTerrainAtOrigin(terrain(), origin), 35);
  assert.equal(sampleWorld2DTerrainAtOrigin(terrain(), { lat: 1, lng: 4 }), null);
  assert.equal(sampleWorld2DTerrainAtOrigin(terrain({ elevationsM: [10, 20, Number.NaN, 40] }), origin), null);
});

test("map DEM masks independent terrain and blocks when its center sample is invalid", () => {
  const independent = { source: "flat" };
  const active = resolveWorld2DTerrainState(terrain(), independent, origin, 2000);
  assert.equal(active.active.source, "map-dem");
  assert.equal(active.satisfied, true);

  const invalidMapDem = terrain({ bbox: [20, 20, 21, 21] });
  const blocked = resolveWorld2DTerrainState(invalidMapDem, independent, origin, 2000);
  assert.equal(blocked.active.source, "map-dem");
  assert.equal(blocked.satisfied, false);
});

test("independent terrain restores only while valid for the current origin and radius", () => {
  assert.equal(resolveWorld2DTerrainState(null, { source: "flat" }, origin, 2000).active.source, "flat");
  assert.equal(
    resolveWorld2DTerrainState(null, { source: "upload", layer: terrain() }, origin, 2000).active.source,
    "upload",
  );
  assert.equal(
    resolveWorld2DTerrainState(null, { source: "upload", layer: terrain({ bbox: [10, 10, 11, 11] }) }, origin, 2000)
      .active.source,
    "none",
  );

  const gedtm = terrain({
    sourceFileName: "gedtm30-saved-grid.tif",
    sourceName: "GEDTM30 v20250611",
    widthM: 4000,
    coverageRadiusM: 2000,
  });
  const savedChoice = {
    source: "gedtm30",
    layer: gedtm,
    coverageId: gedtm.sourceFileName,
    preparedOrigin: origin,
    radiusM: 2000,
  };
  assert.equal(resolveWorld2DTerrainState(null, savedChoice, origin, 2000).active.source, "gedtm30");
  assert.equal(resolveWorld2DTerrainState(null, { ...savedChoice, radiusM: 1000 }, origin, 2000).active.source, "none");
  assert.equal(
    resolveWorld2DTerrainState(null, { ...savedChoice, preparedOrigin: { lat: 2, lng: 2 } }, origin, 2000).active
      .source,
    "none",
  );
});

test("Next eligibility checks location, coordinate errors, pending work and terrain", () => {
  const base = {
    origin,
    hasCoordinateError: false,
    importPending: false,
    datasetPending: false,
    uploadPending: false,
    preparePending: false,
    savePending: false,
    terrain: resolveWorld2DTerrainState(null, { source: "flat" }, origin, 2000),
  };
  assert.equal(isWorld2DNextEligible(base), true);
  for (const blocker of [
    "hasCoordinateError",
    "importPending",
    "datasetPending",
    "uploadPending",
    "preparePending",
    "savePending",
  ]) {
    assert.equal(isWorld2DNextEligible({ ...base, [blocker]: true }), false, blocker);
  }
  assert.equal(isWorld2DNextEligible({ ...base, origin: { lat: 86, lng: 2 } }), false);
  assert.equal(isWorld2DNextEligible({ ...base, terrain: { active: { source: "none" }, satisfied: false } }), false);
});

test("generation predicate rejects stale completions regardless of completion order", () => {
  const generationA = 1;
  const generationB = 2;
  assert.equal(isCurrentWorld2DGeneration(generationA, generationB), false);
  assert.equal(isCurrentWorld2DGeneration(generationB, generationB), true);
  assert.equal(isCurrentWorld2DGeneration(generationA, generationA), true);
});
