const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const fs = require("node:fs");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

require.extensions[".tsx"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const originalLoad = Module._load;
const areaContexts = [];

Module._load = function (request, parent, isMain) {
  if (request === "./sync-area-entities") return { addAreaAndAvoidEntities: (context) => areaContexts.push(context) };
  if (request === "./sync-home-entities") return { addHomeConnectorEntities: () => undefined };
  if (request === "./sync-route-entities") return { addRouteEntities: () => undefined };
  if (request === "./sync-map-scene-layer") return { syncMapSceneLayer: () => undefined };
  if (request === "./sync-world-terrain") return { syncWorldTerrain: () => [] };
  if (request === "./scene-entity-ownership") return { removeSceneEntitiesInLayer: () => undefined };
  if (request === "./mission-scene-helpers") return { safeColor: () => null, themeColor: () => "" };
  if (request === "@/domain/mission-model") return { missionOrigin: () => ({ latitude: 0, longitude: 0 }) };
  if (request === "@/config/dev-scenarios") return { DEV_SCENARIO_IDS: {} };
  return originalLoad.call(this, request, parent, isMain);
};

const { syncCommittedMissionEntities } = require("../src/features/scene/sync-committed-layer.ts");
const { DevScenarioProvider, useAreaVisualVersion } = require("../src/shared/dev-scenario-state.tsx");

function sync(areaVisualVersion) {
  const params = {
    viewer: { entities: {} },
    Cesium: {},
    mission: {},
    selection: null,
    simActive: false,
    showAreaSurface: false,
    focusedPhotoWaypointId: null,
    worldModelActive: false,
    worldModelSurfaceKey: "",
  };
  syncCommittedMissionEntities(areaVisualVersion ? { ...params, areaVisualVersion } : params);
  return areaContexts.at(-1);
}

test("committed Area sync defaults to Current when callers omit a visual version", () => {
  assert.equal(sync().areaVisualVersion, "current");
});

test("committed Area sync forwards Legacy to the Area renderer", () => {
  assert.equal(sync("legacy").areaVisualVersion, "legacy");
});

test("Area visual version is Current without an enabled Dev Tool provider", () => {
  function Probe() {
    return React.createElement("span", null, useAreaVisualVersion().version);
  }

  assert.equal(renderToStaticMarkup(React.createElement(Probe)), "<span>current</span>");
  assert.equal(
    renderToStaticMarkup(React.createElement(DevScenarioProvider, { enabled: false }, React.createElement(Probe))),
    "<span>current</span>",
  );
  assert.equal(
    renderToStaticMarkup(React.createElement(DevScenarioProvider, { enabled: true }, React.createElement(Probe))),
    "<span>current</span>",
  );
});
