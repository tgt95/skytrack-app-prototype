const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const React = require("react");
const ts = require("typescript");
const { renderToStaticMarkup } = require("react-dom/server");
const {
  emptyMission,
  getMissionDroneHome,
  getMissionHomeDepartures,
  groupMissionDroneHomes,
  normalizeMissionRoutes,
  setMissionDroneHome,
} = require("../src/domain/mission-model.ts");
const { exportMissionDroneFleet, importMissionDroneFleet } = require("../src/domain/mission-code-fleet.ts");
const { buildFleetSimPlan } = require("../src/features/simulation/simulation-model.ts");
const { buildPreview, previewPositionsAt } = require("../src/features/simulation/mission-preview-model.ts");
const { addHomeConnectorEntities } = require("../src/features/scene/sync-home-entities.ts");

function loadMissionPreviewComponent() {
  const originalLoad = Module._load;
  const originalTsxLoader = require.extensions[".tsx"];
  require.extensions[".tsx"] = (module, filename) => {
    const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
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
  const primitive =
    (tag) =>
    ({ children, ...props }) =>
      React.createElement(
        tag,
        Object.fromEntries(
          Object.entries(props).filter(
            ([key]) =>
              key === "aria-label" ||
              key === "className" ||
              key === "data-testid" ||
              key === "disabled" ||
              key === "role" ||
              key === "type" ||
              key === "value",
          ),
        ),
        children,
      );
  Module._load = function (request, parentModule, isMain) {
    if (request === "@phosphor-icons/react") {
      return { AirplaneTakeoffIcon: primitive("svg") };
    }
    if (request === "skytrack-ui/button") return { Button: primitive("button") };
    if (request === "skytrack-ui/badge") return { Badge: primitive("span") };
    if (request === "skytrack-ui/slider") {
      return {
        Slider: primitive("div"),
        SliderControl: primitive("div"),
        SliderIndicator: primitive("span"),
        SliderThumb: primitive("input"),
        SliderTrack: primitive("div"),
      };
    }
    if (request === "skytrack-ui/switch") {
      return { Switch: primitive("button"), SwitchThumb: primitive("span") };
    }
    if (request === "skytrack-ui/select") {
      return {
        Select: primitive("div"),
        SelectIcon: primitive("span"),
        SelectItem: primitive("div"),
        SelectItemIndicator: primitive("span"),
        SelectItemText: primitive("span"),
        SelectList: primitive("div"),
        SelectPopup: primitive("div"),
        SelectPortal: primitive("div"),
        SelectPositioner: primitive("div"),
        SelectTrigger: primitive("button"),
        SelectValue: primitive("span"),
      };
    }
    return originalLoad.call(this, request, parentModule, isMain);
  };
  try {
    return require("../src/features/simulation/mission-preview.tsx").default;
  } finally {
    Module._load = originalLoad;
    if (originalTsxLoader) require.extensions[".tsx"] = originalTsxLoader;
    else delete require.extensions[".tsx"];
  }
}

const MissionPreview = loadMissionPreviewComponent();

function wp(id, seq, routeId, x, y = -18, z = 12) {
  return { id, seq, routeId, x, y, z, actions: [] };
}

function twoDroneMission() {
  return normalizeMissionRoutes({
    ...emptyMission(),
    id: "preview-fleet-fixture",
    spawn: { x: 0, y: -18 },
    takeoffAltM: 12,
    drones: [
      { id: "d-alpha", profileId: "p-a", name: "Alpha", airframe: "Quad A", colorToken: "blue" },
      { id: "d-bravo", profileId: "p-b", name: "Bravo", airframe: "Quad B", colorToken: "orange" },
    ],
    routes: [
      { id: "r-a1", label: "Alpha 1", assignedDroneId: "d-alpha" },
      { id: "r-b1", label: "Bravo 1", assignedDroneId: "d-bravo" },
      { id: "r-a2", label: "Alpha 2", assignedDroneId: "d-alpha" },
    ],
    sequenceOrder: [
      { type: "route", id: "r-a1" },
      { type: "route", id: "r-b1" },
      { type: "route", id: "r-a2" },
    ],
    waypoints: [
      wp("a1-1", 1, "r-a1", 10, -18, 12),
      wp("a1-2", 2, "r-a1", 20, -18, 12),
      wp("b1-1", 3, "r-b1", 50, 20, 15),
      wp("b1-2", 4, "r-b1", 160, 20, 15),
      wp("a2-1", 5, "r-a2", 24, -10, 12),
      wp("a2-2", 6, "r-a2", 30, -10, 12),
    ],
  });
}

function createFakeViewer() {
  const entities = [];
  const Cesium = {
    Cartesian2: class Cartesian2 {
      constructor(x, y) {
        this.x = x;
        this.y = y;
      }
    },
    Cartesian3: {
      fromDegrees: (lng, lat, height) => ({ lng, lat, height }),
      fromDegreesArrayHeights: (arr) => arr,
    },
    Cartographic: { fromDegrees: (lng, lat) => ({ lng, lat }) },
    Color: Object.assign(
      { WHITE: "WHITE" },
      {
        fromCssColorString: (hex) => ({
          hex,
          toCssColorString: () => hex,
          withAlpha: (alpha) => ({
            hex,
            alpha,
            toCssColorString: () => hex,
            withAlpha: (a) => ({ hex, alpha: a, toCssColorString: () => hex }),
          }),
        }),
      },
    ),
    VerticalOrigin: { BOTTOM: "BOTTOM", CENTER: "CENTER" },
    PolylineDashMaterialProperty: class PolylineDashMaterialProperty {
      constructor(opts) {
        Object.assign(this, opts);
      }
    },
    ArcType: { NONE: "NONE" },
  };
  const viewer = {
    entities: {
      add: (entity) => {
        entities.push(entity);
        return entity;
      },
    },
    scene: {
      globe: { getHeight: () => 0 },
    },
  };
  return { viewer, Cesium, entities };
}

test("getMissionHomeDepartures returns one shared-Home target per assigned drone in sequence order", () => {
  const mission = twoDroneMission();
  const departures = getMissionHomeDepartures(mission);
  assert.equal(departures.length, 2);
  assert.equal(departures[0].droneId, "d-alpha");
  assert.deepEqual(departures[0].start, { x: 10, y: -18, z: 12 });
  assert.equal(departures[1].droneId, "d-bravo");
  assert.deepEqual(departures[1].start, { x: 50, y: 20, z: 15 });
});

test("addHomeConnectorEntities renders distinct departure connectors and per-drone Home markers", () => {
  const multi = setMissionDroneHome(twoDroneMission(), "d-bravo", { x: 40, y: 15 });
  const { viewer, Cesium, entities } = createFakeViewer();
  addHomeConnectorEntities({
    viewer,
    Cesium,
    mission: multi,
    origin: { lat: 10, lng: 106 },
    cssColor: (name, alpha) => ({
      name,
      alpha,
      toCssColorString: () => name,
      withAlpha: (a) => ({ name, alpha: a, toCssColorString: () => name }),
    }),
  });
  const alphaHome = entities.find((e) => e.id === "ms-home-point");
  const bravoHome = entities.find((e) => e.id === "ms-home-point-d-bravo");
  assert.ok(alphaHome);
  assert.ok(bravoHome);
  assert.equal(alphaHome.label.text, "TAKE-OFF · Alpha");
  assert.equal(bravoHome.label.text, "TAKE-OFF · Bravo");
  assert.notDeepEqual(alphaHome.position, bravoHome.position);
  const alphaDep = entities.find((e) => e.id === "ms-home-departure-d-alpha");
  const bravoDep = entities.find((e) => e.id === "ms-home-departure-d-bravo");
  assert.ok(alphaDep);
  assert.ok(bravoDep);
  assert.notEqual(alphaDep.polyline.material.color.hex, bravoDep.polyline.material.color.hex);
  assert.notDeepEqual(alphaDep.polyline.positions.slice(0, 6), bravoDep.polyline.positions.slice(0, 6));
  assert.notDeepEqual(alphaDep.polyline.positions.slice(6), bravoDep.polyline.positions.slice(6));

  const single = {
    ...emptyMission(),
    routes: [{ id: "r-1", label: "Route 1" }],
    sequenceOrder: [{ type: "route", id: "r-1" }],
    waypoints: [wp("w1", 1, "r-1", 10), wp("w2", 2, "r-1", 20)],
  };
  const singleCtx = createFakeViewer();
  addHomeConnectorEntities({
    viewer: singleCtx.viewer,
    Cesium: singleCtx.Cesium,
    mission: single,
    origin: { lat: 10, lng: 106 },
    cssColor: (name, alpha) => ({
      name,
      alpha,
      toCssColorString: () => name,
      withAlpha: (a) => ({ name, alpha: a, toCssColorString: () => name }),
    }),
  });
  assert.ok(singleCtx.entities.some((e) => e.id === "ms-home-departure"));
  assert.ok(!singleCtx.entities.some((e) => e.id.startsWith("ms-home-departure-")));
});

test("setMissionDroneHome sets independent Home points, keeps worldHome for secondary, and round-trips Code JSON", () => {
  const base = {
    ...twoDroneMission(),
    worldHome: { worldId: "w-1", revision: 1, groundElevationM: 4.5 },
  };
  const afterSecondary = setMissionDroneHome(base, "d-bravo", { x: 45, y: 12 });
  assert.deepEqual(getMissionDroneHome(afterSecondary, "d-alpha"), { x: 0, y: -18 });
  assert.deepEqual(getMissionDroneHome(afterSecondary, "d-bravo"), { x: 45, y: 12 });
  assert.deepEqual(afterSecondary.spawn, { x: 0, y: -18 });
  assert.deepEqual(afterSecondary.worldHome, base.worldHome);

  const afterPrimary = setMissionDroneHome(afterSecondary, "d-alpha", { x: -5, y: -22 });
  assert.deepEqual(afterPrimary.spawn, { x: -5, y: -22 });
  assert.equal(afterPrimary.worldHome, undefined);
  assert.deepEqual(getMissionDroneHome(afterPrimary, "d-bravo"), { x: 45, y: 12 });

  const plan = buildFleetSimPlan(afterPrimary);
  const alphaPlan = plan.dronePlans.find((d) => d.droneId === "d-alpha");
  const bravoPlan = plan.dronePlans.find((d) => d.droneId === "d-bravo");
  assert.deepEqual({ x: alphaPlan.legs[0].ax, y: alphaPlan.legs[0].ay }, { x: -5, y: -22 });
  assert.deepEqual({ x: bravoPlan.legs[0].ax, y: bravoPlan.legs[0].ay }, { x: 45, y: 12 });

  const exported = exportMissionDroneFleet(afterPrimary.drones);
  const imported = importMissionDroneFleet(exported);
  assert.deepEqual(imported.drones[0].home, { x: -5, y: -22 });
  assert.deepEqual(imported.drones[1].home, { x: 45, y: 12 });
});

test("scene-viewer-entities uses 3D drone model and quad billboard with name pill for fleet drones", () => {
  const src = fs.readFileSync("src/features/scene/scene-viewer-entities.ts", "utf8");
  assert.match(src, /loadMissionDroneModel/);
  assert.match(src, /droneMarkerImage\(hex\)/);
  assert.match(src, /fleetDrone\.droneName/);
  assert.match(src, /showBackground:\s*true/);
  assert.doesNotMatch(src, /pixelSize:\s*13/);
  // Ensure entry is initialized and stored BEFORE loadMissionDroneModel fires synchronous onState("loading").
  const setIndex = src.indexOf("fleetDroneModels.set(fleetDrone.droneId, entry)");
  const loadIndex = src.indexOf("entry.model = loadMissionDroneModel(");
  assert.ok(setIndex > 0 && loadIndex > setIndex, "entry must be initialized before loadMissionDroneModel");
});

test("snapped Home elevation persists per drone, feeds missionGroundElevation, and telemetry shows mode labels", () => {
  const { missionGroundElevation } = require("../src/features/scene/mission-ground-elevation.ts");
  const mission = setMissionDroneHome(twoDroneMission(), "d-bravo", { x: 40, y: 15 }, 6.42);
  const bravo = mission.drones.find((d) => d.id === "d-bravo");
  assert.equal(bravo.homeElevationM, 6.42);

  const imported = importMissionDroneFleet(exportMissionDroneFleet(mission.drones));
  assert.equal(imported.drones[1].homeElevationM, 6.42);

  const fakeCtx = createFakeViewer();
  assert.equal(
    missionGroundElevation(fakeCtx.viewer, fakeCtx.Cesium, mission, { lat: 10, lng: 106 }, { x: 40, y: 15 }),
    6.42,
  );
  assert.equal(
    missionGroundElevation(fakeCtx.viewer, fakeCtx.Cesium, mission, { lat: 10, lng: 106 }, { x: 0, y: -18 }),
    0,
  );

  const telemetrySrc = fs.readFileSync("src/features/simulation/telemetry-overlay.tsx", "utf8");
  assert.match(telemetrySrc, /\{drone\.telemetry\.mode\}/);
  assert.match(telemetrySrc, /flex-1 overflow-x-auto/);
  assert.match(telemetrySrc, /shrink-0 items-center gap-2/);

  const clickSrc = fs.readFileSync("src/features/scene/scene-click-flow.ts", "utf8");
  assert.match(clickSrc, /pickHomeSurface/);
  assert.match(clickSrc, /snappedZ/);
  assert.match(clickSrc, /carto\.height/);

  const homeSrc = fs.readFileSync("src/features/scene/sync-home-entities.ts", "utf8");
  assert.match(homeSrc, /pixelSize:\s*isMultiDrone \? 15 : 18/);
  assert.doesNotMatch(homeSrc, /elevation \+ 0\.8/);
});

test("groupMissionDroneHomes merges coinciding Home points and labels count cleanly", () => {
  const sharedAll = {
    ...twoDroneMission(),
    drones: [
      { id: "d1", name: "DJI Air 2S", airframe: "Quad", colorToken: "blue" },
      { id: "d2", name: "Mini-Pro", airframe: "Quad", colorToken: "orange" },
      { id: "d3", name: "Tiny Whoop", airframe: "Quad", colorToken: "green" },
    ],
  };
  const allMerged = groupMissionDroneHomes(sharedAll);
  assert.equal(allMerged.length, 1);
  assert.equal(allMerged[0].label, "TAKE-OFF · 3 drones");
  assert.equal(allMerged[0].description, "Shared Take-off (DJI Air 2S, Mini-Pro, Tiny Whoop)");

  const split = setMissionDroneHome(sharedAll, "d3", { x: 25, y: 10 });
  const splitGroups = groupMissionDroneHomes(split);
  assert.equal(splitGroups.length, 2);
  assert.equal(splitGroups[0].label, "TAKE-OFF · 2 drones");
  assert.equal(splitGroups[1].label, "TAKE-OFF · Tiny Whoop");

  const fakeCtx = createFakeViewer();
  addHomeConnectorEntities({
    viewer: fakeCtx.viewer,
    Cesium: fakeCtx.Cesium,
    mission: sharedAll,
    origin: { lat: 10, lng: 106 },
    cssColor: (name, alpha) => ({
      name,
      alpha,
      toCssColorString: () => name,
      withAlpha: (a) => ({ name, alpha: a, toCssColorString: () => name }),
    }),
  });
  assert.equal(fakeCtx.entities.filter((e) => e.id.startsWith("ms-home-point")).length, 1);
  assert.equal(fakeCtx.entities.find((e) => e.id === "ms-home-point").label.text, "TAKE-OFF · 3 drones");

  const areaSrc = fs.readFileSync("src/features/scene/sync-area-entities.ts", "utf8");
  const zoneSurfaceSrc = fs.readFileSync("src/features/scene/zone-contact-surface.ts", "utf8");
  assert.match(areaSrc, /sampleZoneWorldHeights/);
  assert.match(zoneSurfaceSrc, /sampleHeightSupported/);
  assert.match(areaSrc, /subdividedRing/);

  const cardSrc = fs.readFileSync("src/features/design/sequence/area-inspector-card.tsx", "utf8");
  const reconIndex = cardSrc.indexOf('label="Reconnaissance flight"');
  const assignedIndex = cardSrc.indexOf("<AssignedDroneSelect");
  assert.ok(reconIndex > 0 && assignedIndex > reconIndex, "AssignedDroneSelect must sit below Reconnaissance flight");
});

test("multi-drone preview keeps separate routes, shared Home/takeoff, and samples both drones", () => {
  const mission = twoDroneMission();
  const preview = buildPreview(mission, true);
  assert.equal(preview.transferBlocked, false);
  assert.equal(preview.droneRoutes.length, 2);

  const alphaRoute = preview.droneRoutes.find((r) => r.droneId === "d-alpha");
  const bravoRoute = preview.droneRoutes.find((r) => r.droneId === "d-bravo");
  assert.ok(alphaRoute);
  assert.ok(bravoRoute);
  assert.deepEqual(alphaRoute.points[0], { x: 0, y: -18, z: 0 });
  assert.deepEqual(bravoRoute.points[0], { x: 0, y: -18, z: 0 });
  assert.deepEqual(
    alphaRoute.waypoints.map((w) => w.waypoint.seq),
    [1, 2, 5, 6],
  );
  assert.deepEqual(
    bravoRoute.waypoints.map((w) => w.waypoint.seq),
    [3, 4],
  );

  const midPoses = previewPositionsAt(mission, preview.duration / 2, true);
  assert.equal(midPoses.length, 2);
  assert.notDeepEqual(midPoses[0].position, midPoses[1].position);

  const endPoses = previewPositionsAt(mission, preview.duration, true);
  assert.equal(endPoses.length, 2);
  assert.deepEqual(endPoses[0].position, { x: 0, y: -18, z: 0 });
  assert.deepEqual(endPoses[1].position, { x: 0, y: -18, z: 0 });

  const markup = renderToStaticMarkup(
    React.createElement(MissionPreview, {
      mission,
      onSelectWaypoint: () => {},
      previewPositionRef: { current: null },
      previewFleetPositionsRef: { current: [] },
      previewCaptureRef: { current: null },
    }),
  );
  assert.match(markup, /data-testid="ms-preview-route-d-alpha"/);
  assert.match(markup, /data-testid="ms-preview-route-d-bravo"/);
  assert.match(markup, /data-testid="ms-preview-drone-marker-d-alpha"/);
  assert.match(markup, /data-testid="ms-preview-drone-marker-d-bravo"/);
  assert.match(markup, />Drone</);
  assert.match(markup, /Alpha/);
  assert.match(markup, /Bravo/);
});

test("a blocked assigned drone Take-off rejects the entire fleet plan", () => {
  const base = twoDroneMission();
  const mission = {
    ...base,
    drones: [
      { ...base.drones[0], home: { x: 0, y: -18 } },
      { ...base.drones[1], home: { x: 500, y: 500 } },
    ],
    avoids: [
      {
        id: "avoid-bravo-takeoff",
        label: "Blocks Bravo Take-off",
        zoneKind: "exclusion",
        points: [
          { x: 490, y: 490 },
          { x: 510, y: 490 },
          { x: 510, y: 510 },
          { x: 490, y: 510 },
        ],
        baseAltM: 0,
        heightM: 50,
        clearanceM: 0,
      },
    ],
  };
  assert.equal(mission.drones.length, 2);
  assert.ok(mission.drones.every((drone) => mission.routes.some((route) => route.assignedDroneId === drone.id)));
  assert.equal(buildFleetSimPlan(mission), null);
});

test("blocked transfer on one fleet drone keeps Preview and fleet plan unavailable (no partial fleet)", () => {
  // Enclose Alpha's Route 1 end (20, -18) inside an exclusion zone so the transfer cannot detour out.
  const mission = {
    ...twoDroneMission(),
    avoids: [
      {
        id: "avoid-alpha-transfer",
        label: "Blocks Alpha transfer",
        zoneKind: "exclusion",
        points: [
          { x: 15, y: -23 },
          { x: 25, y: -23 },
          { x: 25, y: -13 },
          { x: 15, y: -13 },
        ],
        baseAltM: 0,
        heightM: 30,
      },
    ],
  };
  assert.equal(buildFleetSimPlan(mission), null);
  const preview = buildPreview(mission, true);
  assert.equal(preview.transferBlocked, true);
  assert.equal(preview.droneRoutes.length, 0);
  assert.equal(preview.duration, 0);
  assert.deepEqual(previewPositionsAt(mission, 1, true), []);
});
