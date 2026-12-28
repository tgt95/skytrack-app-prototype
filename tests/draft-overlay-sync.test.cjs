const test = require("node:test");
const assert = require("node:assert/strict");
const {
  beginDraftEntitySync,
  finishDraftEntitySync,
  syncDraftEntity,
} = require("../src/features/scene/scene-draft-entities.ts");
const { clearDraftOverlayCache, syncDraftOverlay } = require("../src/features/scene/scene-draft-sync.ts");
const { renderDraftOverlayCanvas } = require("../src/features/scene/scene-draft-overlay-canvas.ts");
const { emptyMission } = require("../src/domain/mission-model.ts");
const { staticDraftFloorBounds } = require("../src/features/scene/scene-draft-floor.ts");
const { addAreaAndAvoidEntities } = require("../src/features/scene/sync-area-entities.ts");
const { surfaceEnuToCartesian } = require("../src/features/scene/exclusion-volume-mesh.ts");
const { minusMarkerImage } = require("../src/features/scene/mission-scene-helpers.ts");
const Cesium = require("cesium");
const fs = require("node:fs");

function fakeViewer() {
  const values = [];
  return {
    entities: {
      values,
      getById(id) {
        return values.find((entity) => entity.id === id);
      },
      add(options) {
        const entity = { id: options.id };
        values.push(entity);
        return entity;
      },
      remove(entity) {
        const index = values.indexOf(entity);
        if (index === -1) return false;
        values.splice(index, 1);
        return true;
      },
    },
  };
}

test("recovered draft and committed No landing renderers keep snapped per-corner surface height", () => {
  const draft = fs.readFileSync("src/features/scene/scene-draft-sync.ts", "utf8");
  const committed = fs.readFileSync("src/features/scene/sync-area-entities.ts", "utf8");
  assert.match(draft, /exclusionDraftPreview:[\s\S]*floorPreview:[\s\S]*worldBoundsXY\?/);
  assert.match(draft, /floorPoints: floorPreview\?\.points[\s\S]*floorPreview\?\.altitudeM[\s\S]*worldBoundsXY/);
  const surfaceRenderer = fs.readFileSync("src/features/scene/zone-surface-render.ts", "utf8");
  assert.match(surfaceRenderer, /draftTool === "area" && shape !== "cylinder" && ring\.length > 0/);
  assert.match(surfaceRenderer, /worldModelActive && draftTool === "avoid" && shape === "polygon"\) return false/);
  assert.doesNotMatch(surfaceRenderer, /ensureZoneContactSurface/);
  assert.match(draft, /renderDraftZoneSurface/);
  assert.match(committed, /buildNoLandingCartesians/);
  assert.match(committed, /\.\.\.noLandingCartesians, noLandingCartesians\[0\]!\]/);
  assert.match(committed, /const batchSamples = noLanding\s+\? \[null\]/);
  assert.match(committed, /const hasContactSurface = false/);
});

function runtimeViewer(groundHeight = 7) {
  const values = [];
  const primitives = [];
  let sampleHeightCalls = 0;
  const viewer = {
    entities: {
      values,
      getById(id) {
        return values.find((entity) => entity.id === id);
      },
      add(options) {
        const entity = new Cesium.Entity(options);
        values.push(entity);
        return entity;
      },
      remove(entity) {
        const index = values.indexOf(entity);
        if (index < 0) return false;
        values.splice(index, 1);
        return true;
      },
    },
    scene: {
      sampleHeightSupported: true,
      sampleHeight() {
        sampleHeightCalls += 1;
        return 7;
      },
      globe: { show: true, getHeight: () => groundHeight },
      primitives: {
        get length() {
          return primitives.length;
        },
        get(index) {
          return primitives[index];
        },
        add(primitive) {
          primitives.push(primitive);
          return primitive;
        },
        remove(primitive) {
          const index = primitives.indexOf(primitive);
          if (index < 0) return false;
          primitives.splice(index, 1);
          return true;
        },
      },
      requestRender() {},
    },
    get sampleHeightCalls() {
      return sampleHeightCalls;
    },
    primitives,
  };
  return viewer;
}

test("dynamic World bounds expand the floor and the draft floor keeps a negative ruler altitude", () => {
  const mission = emptyMission();
  mission.origin = { lat: 34, lng: -117 };
  const worldBoundsXY = { minX: -310, minY: -210, maxX: 325, maxY: 215 };
  const bounds = staticDraftFloorBounds(mission, worldBoundsXY);
  assert.ok(bounds.minX <= -310 && bounds.maxX >= 325);
  assert.ok(bounds.minY <= -210 && bounds.maxY >= 215);
  assert.ok(bounds.maxX - bounds.minX > 120, "dynamic World floor has no 120 m extent cap");
  assert.ok(bounds.spacing > 5, "spacing grows to keep the large grid readable");

  const viewer = runtimeViewer(0);
  syncDraftOverlay(
    viewer,
    Cesium,
    mission,
    [],
    "area",
    "polygon",
    null,
    false,
    { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
    { type: "all", heightM: 15, clearanceM: 0 },
    -23.1,
    true,
    false,
    "",
    null,
    null,
    worldBoundsXY,
  );
  const plane = viewer.entities.getById("ms-draw-plane");
  const positions = plane.polygon.hierarchy.getValue(Cesium.JulianDate.now()).positions;
  assert.ok(positions.every((position) => Math.abs(Cesium.Cartographic.fromCartesian(position).height + 23.1) < 0.01));
});

test("3D Area, Exclusion, and Inclusion cylinder drafts skip sampleHeight and use center altitude", () => {
  const mission = emptyMission();
  mission.origin = { lat: 34, lng: -117 };
  for (const tool of ["area", "avoid", "inclusion"]) {
    const viewer = runtimeViewer();
    const priorDocument = global.document;
    global.document = {
      createElement: () => ({ getContext: () => null, toDataURL: () => "data:image/png;base64,test" }),
    };
    try {
      syncDraftOverlay(
        viewer,
        Cesium,
        mission,
        [{ x: 10, y: 20 }],
        tool,
        "cylinder",
        { x: 30, y: 40 },
        false,
        { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
        { type: "all", heightM: 15, clearanceM: 0 },
        0,
        false,
        true,
        "world-key",
        null,
        null,
        null,
      );
    } finally {
      if (priorDocument === undefined) delete global.document;
      else global.document = priorDocument;
    }
    assert.equal(viewer.sampleHeightCalls, 0, `${tool} cylinder must not sample 32 perimeter heights`);
    assert.ok(viewer.entities.getById("ms-pending-circle-preview"));
    const fill = viewer.entities.getById("ms-pending-zone-fill");
    assert.ok(fill);
    const positions = fill.polygon.hierarchy.getValue(Cesium.JulianDate.now()).positions;
    assert.ok(positions.length >= 32);
    assert.ok(
      positions.every((position) => Math.abs(Cesium.Cartographic.fromCartesian(position).height - 7.04) < 0.02),
    );
    assert.equal(viewer.primitives.length, 0, "cylinder draft does not create a sampled contact primitive");
  }
});

test("3D World cylinder volume drafts use picked center altitude without sampling", () => {
  const mission = emptyMission();
  mission.worldType = "3D";
  mission.world = "Imported World";
  mission.origin = { lat: 34, lng: -117 };
  const viewer = runtimeViewer(7);
  syncDraftOverlay(
    viewer,
    Cesium,
    mission,
    [{ x: 10, y: 20, z: 18.75 }],
    "avoid",
    "cylinder",
    { x: 30, y: 40 },
    false,
    { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
    { type: "all", heightM: 15, clearanceM: 0 },
    0,
    false,
    true,
    "world-key",
    null,
    null,
    null,
  );
  assert.equal(viewer.sampleHeightCalls, 0);
  const fill = viewer.entities.getById("ms-pending-zone-fill");
  assert.ok(fill);
  const positions = fill.polygon.hierarchy.getValue(Cesium.JulianDate.now()).positions;
  assert.ok(positions.length >= 32);
  assert.ok(
    positions.every((position) => Math.abs(Cesium.Cartographic.fromCartesian(position).height - 18.79) < 0.02),
    "cylinder bottom follows the picked ENU Z plus the 0.04 m surface offset",
  );
  const cap = viewer.entities.getById("ms-pending-zone-cap");
  const topHeight = fill.polygon.extrudedHeight
    ? fill.polygon.extrudedHeight.getValue(Cesium.JulianDate.now())
    : cap?.polygon.height;
  assert.ok(Math.abs(topHeight - 33.79) < 0.02);
});

test("3D Exclusion polygon draft with picked surface Z skips samples and volume previews", () => {
  const mission = emptyMission();
  mission.worldType = "3D";
  mission.world = "Imported World";
  mission.origin = { lat: 34, lng: -117 };
  const points = [
    { x: 0, y: 0, z: 8.2 },
    { x: 180, y: 0, z: 10.4 },
    { x: 180, y: 150, z: 14.1 },
    { x: 0, y: 150, z: 11.7 },
  ];
  const viewer = runtimeViewer(7);
  syncDraftOverlay(
    viewer,
    Cesium,
    mission,
    points,
    "avoid",
    "polygon",
    null,
    false,
    { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
    { type: "all", heightM: 15, clearanceM: 0 },
    0,
    false,
    true,
    "world-key",
    null,
    null,
    null,
  );

  assert.equal(viewer.sampleHeightCalls, 0);
  assert.equal(viewer.primitives.length, 0);
  assert.ok(viewer.entities.getById("ms-pending-line"));
  assert.equal(viewer.entities.getById("ms-pending-zone-fill"), undefined);
  assert.equal(viewer.entities.getById("ms-pending-zone-cap"), undefined);
});

test("draft preview polylines dash below the World and 3D Avoid edges meet snapped markers", () => {
  const mission = emptyMission();
  mission.worldType = "3D";
  mission.world = "Imported World";
  mission.origin = { lat: 34, lng: -117 };
  const common = {
    mission,
    areaSettings: { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
    avoidSettings: { type: "all", heightM: 15, clearanceM: 0 },
    rulerAlt: 3,
    showPlane: false,
    worldModelActive: true,
  };
  const sync = (viewer, points, tool, shape, cursor = null) =>
    syncDraftOverlay(
      viewer,
      Cesium,
      mission,
      points,
      tool,
      shape,
      cursor,
      false,
      common.areaSettings,
      common.avoidSettings,
      common.rulerAlt,
      common.showPlane,
      common.worldModelActive,
      "world-key",
    );
  const expectDepthFail = (viewer, ids) => {
    for (const id of ids) {
      const entity = viewer.entities.getById(id);
      assert.ok(entity, `${id} should exist`);
      assert.ok(
        entity.polyline.depthFailMaterial instanceof Cesium.PolylineDashMaterialProperty,
        `${id} should dash below the World`,
      );
    }
  };

  const avoidViewer = runtimeViewer();
  const avoidPoints = [
    { x: 0, y: 0, z: 8.2 },
    { x: 180, y: 0, z: 10.4 },
    { x: 180, y: 150, z: 14.1 },
    { x: 0, y: 150, z: 18.75 },
  ];
  sync(avoidViewer, avoidPoints, "avoid", "polygon", { x: 40, y: 200 });
  expectDepthFail(avoidViewer, ["ms-pending-line", "ms-pending-preview-edge"]);
  const snappedMarker = avoidViewer.entities.getById("ms-pending-3").position.getValue(Cesium.JulianDate.now());
  const previewStart = avoidViewer.entities
    .getById("ms-pending-preview-edge")
    .polyline.positions.getValue(Cesium.JulianDate.now())[0];
  assert.ok(
    Cesium.Cartesian3.equalsEpsilon(previewStart, snappedMarker, 1e-7),
    "preview edge starts at the picked 3D waypoint despite a different ruler altitude",
  );

  const areaViewer = runtimeViewer();
  sync(
    areaViewer,
    [
      { x: 0, y: 0, z: 8.2 },
      { x: 80, y: 0, z: 10.4 },
      { x: 80, y: 80, z: 14.1 },
    ],
    "area",
    "polygon",
    { x: 40, y: 100 },
  );
  expectDepthFail(areaViewer, [
    "ms-pending-line",
    "ms-pending-preview-edge",
    "ms-pending-area-preview-close",
    "ms-pending-area-traversal",
  ]);

  const circleViewer = runtimeViewer();
  sync(circleViewer, [{ x: 0, y: 0 }], "area", "cylinder", { x: 12, y: 0 });
  expectDepthFail(circleViewer, ["ms-pending-circle-preview"]);
});

test("draft overlay canvas draws pending dots and visible insertion, removal, and check markers", () => {
  const calls = [];
  const ctx = {
    setTransform: (...args) => calls.push(["transform", ...args]),
    clearRect: (...args) => calls.push(["clear", ...args]),
    beginPath: () => calls.push(["begin"]),
    arc: (...args) => calls.push(["arc", ...args]),
    fill: () => calls.push(["fill"]),
    stroke: () => calls.push(["stroke"]),
    fillText: (...args) => calls.push(["text", ...args]),
  };
  const canvas = { clientWidth: 300, clientHeight: 200, width: 0, height: 0 };
  const point = Cesium.Cartesian3.fromDegrees(-117, 34, 5);
  const entities = [
    new Cesium.Entity({ id: "ms-pending-0", position: point, point: { outlineColor: Cesium.Color.RED } }),
    new Cesium.Entity({ id: "ms-pending-insert-1", position: point, show: true }),
    new Cesium.Entity({
      id: "ms-pending-remove",
      position: Cesium.Cartesian3.fromDegrees(-117.001, 34, 5),
      show: true,
    }),
    new Cesium.Entity({ id: "ms-pending-check", position: Cesium.Cartesian3.fromDegrees(-117.002, 34, 5), show: true }),
  ];
  const viewer = { entities: { values: entities }, clock: { currentTime: Cesium.JulianDate.now() }, scene: {} };
  const fakeCesium = {
    Cartesian3: Cesium.Cartesian3,
    SceneTransforms: { worldToWindowCoordinates: () => ({ x: 40, y: 60 }) },
  };
  const priorWindow = global.window;
  global.window = { devicePixelRatio: 2 };
  try {
    renderDraftOverlayCanvas({ viewer, Cesium: fakeCesium, canvas, ctx });
  } finally {
    if (priorWindow === undefined) delete global.window;
    else global.window = priorWindow;
  }
  assert.equal(canvas.width, 600);
  assert.equal(canvas.height, 400);
  assert.equal(calls.filter(([kind]) => kind === "arc").length, 4);
  assert.deepEqual(
    calls.filter(([kind]) => kind === "text").map((call) => call[1]),
    ["+", "−", "✓"],
  );
});

test("draft overlay canvas ignores hidden markers, undefined projections, and clears empty frames", () => {
  const calls = [];
  const ctx = {
    setTransform() {},
    clearRect: (...args) => calls.push(["clear", ...args]),
    beginPath() {},
    arc: () => calls.push(["arc"]),
    fill() {},
    stroke() {},
    fillText: () => calls.push(["text"]),
  };
  const canvas = { clientWidth: 120, clientHeight: 80, width: 0, height: 0 };
  const time = Cesium.JulianDate.now();
  const entities = [
    new Cesium.Entity({ id: "ms-pending-insert-2", position: Cesium.Cartesian3.ZERO, show: false }),
    new Cesium.Entity({ id: "ms-pending-remove", position: Cesium.Cartesian3.ZERO, show: false }),
    new Cesium.Entity({ id: "ms-pending-check", position: Cesium.Cartesian3.ZERO, show: true }),
  ];
  const viewer = { entities: { values: entities }, clock: { currentTime: time }, scene: {} };
  const fakeCesium = { Cartesian3: Cesium.Cartesian3, SceneTransforms: { worldToWindowCoordinates: () => undefined } };
  const priorWindow = global.window;
  global.window = { devicePixelRatio: 1 };
  try {
    renderDraftOverlayCanvas({ viewer, Cesium: fakeCesium, canvas, ctx });
    assert.equal(calls.filter(([kind]) => kind === "arc").length, 0);
    entities.length = 0;
    renderDraftOverlayCanvas({ viewer, Cesium: fakeCesium, canvas, ctx });
  } finally {
    if (priorWindow === undefined) delete global.window;
    else global.window = priorWindow;
  }
  assert.deepEqual(
    calls.filter(([kind]) => kind === "clear").map((call) => call.slice(1)),
    [
      [0, 0, 120, 80],
      [0, 0, 120, 80],
    ],
  );
});

test("draft overlay canvas keeps its backing size stable across HiDPI frames", () => {
  const transforms = [];
  const ctx = { setTransform: (...args) => transforms.push(args), clearRect() {} };
  const parentElement = { clientWidth: 320, clientHeight: 180 };
  const canvas = {
    parentElement,
    width: 0,
    height: 0,
    get clientWidth() {
      return this.width;
    },
    get clientHeight() {
      return this.height;
    },
  };
  const viewer = { entities: { values: [] }, clock: { currentTime: 0 }, scene: {} };
  const priorWindow = global.window;
  global.window = { devicePixelRatio: 2 };
  try {
    for (let frame = 0; frame < 20; frame += 1) {
      renderDraftOverlayCanvas({ viewer, Cesium: {}, canvas, ctx });
      assert.equal(canvas.width, 640);
      assert.equal(canvas.height, 360);
    }
  } finally {
    if (priorWindow === undefined) delete global.window;
    else global.window = priorWindow;
  }
  assert.deepEqual(transforms.at(-1), [2, 0, 0, 2, 0, 0]);
});

test("draft overlay canvas skips zero extents and caps oversized backing pixels", () => {
  const transforms = [];
  let clears = 0;
  const ctx = { setTransform: (...args) => transforms.push(args), clearRect: () => (clears += 1) };
  const viewer = { entities: { values: [] }, clock: { currentTime: 0 }, scene: {} };
  const priorWindow = global.window;
  global.window = { devicePixelRatio: 2 };
  try {
    const zeroCanvas = {
      parentElement: { clientWidth: 0, clientHeight: 0 },
      clientWidth: 0,
      clientHeight: 0,
      width: 0,
      height: 0,
    };
    renderDraftOverlayCanvas({ viewer, Cesium: {}, canvas: zeroCanvas, ctx });
    assert.equal(zeroCanvas.width, 0);
    assert.equal(zeroCanvas.height, 0);
    assert.equal(clears, 0);

    const largeCanvas = {
      parentElement: { clientWidth: 9000, clientHeight: 6000 },
      clientWidth: 0,
      clientHeight: 0,
      width: 0,
      height: 0,
    };
    renderDraftOverlayCanvas({ viewer, Cesium: {}, canvas: largeCanvas, ctx });
    assert.equal(largeCanvas.width, 8192);
    assert.equal(largeCanvas.height, 8192);
    assert.deepEqual(transforms[0], [8192 / 9000, 0, 0, 8192 / 6000, 0, 0]);
  } finally {
    if (priorWindow === undefined) delete global.window;
    else global.window = priorWindow;
  }
});

test("mission scene gives the draft overlay canvas full CSS size", () => {
  const source = fs.readFileSync("src/features/scene/mission-scene.tsx", "utf8");
  assert.match(source, /ref={draftOverlayCanvasRef}[\s\S]*?className="[^"]*(?:size-full|w-full[^"]*h-full)[^"]*"/);
});

test("committed 3D Area cylinder samples at most its center and keeps constant-height outlines", () => {
  const mission = emptyMission();
  mission.worldType = "3D";
  mission.origin = { lat: 34, lng: -117 };
  const points = [
    { x: 0, y: 0 },
    { x: 60, y: 0 },
    { x: 60, y: 40 },
    { x: 0, y: 40 },
  ];
  mission.areas = [
    {
      id: "area-cylinder",
      label: "Cylinder area",
      points,
      shape: "cylinder",
      baseAltM: 12,
      assignedDroneId: null,
      scanLines: [],
    },
  ];
  const viewer = runtimeViewer();
  viewer.primitives.push({ _msSurfaceRole: "world", ready: true, show: true });
  const sampled = [];
  viewer.scene.sampleHeight = (cartographic) => {
    sampled.push(cartographic);
    return 7;
  };

  addAreaAndAvoidEntities({
    viewer,
    Cesium,
    mission,
    origin: mission.origin,
    cssColor: (_token, alpha) => Cesium.Color.RED.withAlpha(alpha),
    selection: null,
    showAreaSurface: false,
    areaVisualVersion: "legacy",
    worldModelActive: true,
    worldModelSurfaceKey: "world-key",
  });

  assert.ok(sampled.length <= 1, "cylinder perimeter must not be subdivided or sampled");
  if (sampled.length === 1) {
    const expectedCenter = Cesium.Cartographic.fromDegrees(-116.999675, 34.0001798);
    assert.ok(Math.abs(sampled[0].longitude - expectedCenter.longitude) < 1e-6);
    assert.ok(Math.abs(sampled[0].latitude - expectedCenter.latitude) < 1e-6);
  }
  const outline = viewer.entities.getById("ms-area-outline-area-cylinder");
  assert.ok(outline);
  assert.ok(
    outline.polyline.positions
      .getValue(Cesium.JulianDate.now())
      .every((position) => Math.abs(Cesium.Cartographic.fromCartesian(position).height - 19) < 0.02),
  );
});

test("3D No landing draft and committed polygon use snapped Cartesian corners and a closed outline", () => {
  const mission = emptyMission();
  mission.worldType = "3D";
  mission.origin = { lat: 34, lng: -117 };
  const points = [
    { x: 0, y: 0, z: 3 },
    { x: 18, y: 0, z: 7 },
    { x: 0, y: 16, z: 12 },
  ];
  const viewer = runtimeViewer();
  syncDraftOverlay(
    viewer,
    Cesium,
    mission,
    points,
    "noLanding",
    "polygon",
    null,
    false,
    { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
    { type: "all", heightM: 15, clearanceM: 0 },
    0,
    false,
    true,
    "world-key",
    null,
    null,
    null,
  );
  assert.equal(viewer.sampleHeightCalls, 0);
  assert.equal(viewer.primitives.length, 0);
  const draftFill = viewer.entities.getById("ms-pending-zone-fill");
  assert.equal(draftFill.polygon.perPositionHeight.getValue(Cesium.JulianDate.now()), true);
  const expected = points.map((point) =>
    surfaceEnuToCartesian(Cesium, mission.origin, { ...point, z: point.z + 0.04 }),
  );
  const draftCorners = draftFill.polygon.hierarchy.getValue(Cesium.JulianDate.now()).positions;
  assert.equal(draftCorners.length, expected.length);
  expected.forEach((position, index) =>
    assert.ok(Cesium.Cartesian3.equalsEpsilon(position, draftCorners[index], 1e-7)),
  );
  const draftOutline = viewer.entities
    .getById("ms-pending-no-landing-outline")
    .polyline.positions.getValue(Cesium.JulianDate.now());
  assert.deepEqual(draftOutline, [...expected, expected[0]]);

  const committedViewer = runtimeViewer();
  mission.avoids = [{ id: "nl", label: "No landing", zoneKind: "noLanding", shape: "polygon", points, baseAltM: 0 }];
  addAreaAndAvoidEntities({
    viewer: committedViewer,
    Cesium,
    mission,
    origin: mission.origin,
    cssColor: (_token, alpha) => Cesium.Color.RED.withAlpha(alpha),
    selection: null,
    showAreaSurface: false,
    worldModelActive: true,
    worldModelSurfaceKey: "world-key",
  });
  assert.equal(committedViewer.sampleHeightCalls, 0);
  const committedFill = committedViewer.entities.getById("ms-avoid-nl");
  assert.equal(committedFill.polygon.perPositionHeight.getValue(Cesium.JulianDate.now()), true);
  const committedCorners = committedFill.polygon.hierarchy.getValue(Cesium.JulianDate.now()).positions;
  expected.forEach((position, index) =>
    assert.ok(Cesium.Cartesian3.equalsEpsilon(position, committedCorners[index], 1e-7)),
  );
  const committedOutline = committedViewer.entities
    .getById("ms-avoid-outline-nl")
    .polyline.positions.getValue(Cesium.JulianDate.now());
  assert.deepEqual(committedOutline, [...expected, expected[0]]);
});

test("draft synchronizer keeps stable geometry entities and removes obsolete owned entities", () => {
  const viewer = fakeViewer();
  const Cesium = require("cesium");
  const unrelated = { id: "ms-photo-preserved" };
  viewer.entities.values.push(unrelated);

  const first = beginDraftEntitySync();
  const originalEntity = syncDraftEntity(first, viewer, Cesium, {
    id: "ms-pending-line",
    polyline: { positions: [1, 2, 3], width: 2 },
  });
  finishDraftEntitySync(first, viewer);

  const second = beginDraftEntitySync();
  const updatedEntity = syncDraftEntity(second, viewer, Cesium, {
    id: "ms-pending-line",
    polyline: { positions: [4, 5, 6], width: 3 },
  });
  syncDraftEntity(second, viewer, Cesium, { id: "ms-pending-preview-edge", polyline: { positions: [9] } });
  finishDraftEntitySync(second, viewer);

  assert.equal(updatedEntity, originalEntity);
  assert.deepEqual(updatedEntity.polyline.positions, [4, 5, 6]);
  assert.equal(updatedEntity.polyline.width, 3);
  assert.deepEqual(
    viewer.entities.values.map(({ id }) => id),
    ["ms-photo-preserved", "ms-pending-line", "ms-pending-preview-edge"],
  );

  const empty = beginDraftEntitySync();
  finishDraftEntitySync(empty, viewer);
  assert.deepEqual(
    viewer.entities.values.map(({ id }) => id),
    ["ms-photo-preserved"],
  );
});

test("route and polygon drafts show add midpoints and a latest-point remove marker", () => {
  const mission = emptyMission();
  mission.origin = { lat: 34, lng: -117 };
  const points = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];
  for (const tool of ["route", "area", "avoid", "inclusion", "noLanding"]) {
    const viewer = runtimeViewer();
    syncDraftOverlay(
      viewer,
      Cesium,
      mission,
      points,
      tool,
      "polygon",
      null,
      false,
      { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
      { type: "all", heightM: 15, clearanceM: 0 },
      0,
      false,
      false,
    );
    assert.ok(viewer.entities.getById("ms-pending-line"), `${tool} draws its pending line`);
    assert.ok(viewer.entities.getById("ms-pending-insert-1"), `${tool} creates midpoint (+)`);
    assert.ok(viewer.entities.getById("ms-pending-insert-2"), `${tool} creates every midpoint (+)`);
    const latest = viewer.entities.getById("ms-pending-2");
    assert.ok(latest.point, `${tool} keeps latest point as a clean dot`);
    assert.equal(latest.billboard, undefined, `${tool} does not put a persistent minus icon on the point`);
    const remove = viewer.entities.getById("ms-pending-remove");
    const image = remove.billboard.image.getValue(Cesium.JulianDate.now());
    assert.match(image, /^data:image\/svg\+xml;charset=utf-8,/);
    assert.equal(typeof minusMarkerImage("#123456"), "string");
    assert.match(decodeURIComponent(image), /<path d="M14 22h16"/);
    assert.equal(remove.show, false, `${tool} keeps the remove marker hidden by default`);
    assert.ok(viewer.entities.getById("ms-pending-0").point, `${tool} keeps earlier point markers`);
    assert.ok(viewer.entities.getById("ms-pending-1").point, `${tool} keeps earlier point markers`);
    assert.equal(viewer.entities.getById("ms-pending-1").billboard, undefined);
  }
});

test("draft overlay sync preserves hovered pending marker visibility across cursor updates", () => {
  const viewer = runtimeViewer();
  const mission = emptyMission();
  mission.origin = { lat: 34, lng: -117 };
  const points = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];
  const sync = (cursor) =>
    syncDraftOverlay(
      viewer,
      Cesium,
      mission,
      points,
      "route",
      "polygon",
      cursor,
      false,
      { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
      { type: "all", heightM: 15, clearanceM: 0 },
      0,
      false,
    );

  sync(null);
  viewer.entities.getById("ms-pending-insert-1").show = true;
  viewer.entities.getById("ms-pending-remove").show = true;
  sync({ x: 12, y: 3 });

  assert.equal(viewer.entities.getById("ms-pending-insert-1").show, true);
  assert.equal(viewer.entities.getById("ms-pending-remove").show, true);

  syncDraftOverlay(
    viewer,
    Cesium,
    mission,
    [...points, { x: 0, y: 10 }],
    "route",
    "polygon",
    { x: 0, y: 10 },
    false,
    { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
    { type: "all", heightM: 15, clearanceM: 0 },
    0,
    false,
  );
  assert.equal(
    viewer.entities.getById("ms-pending-insert-1").show,
    false,
    "adding a point resets previous midpoint (+) visibility",
  );
});

test("draft floor static grid is reused across cursor moves and rebuilt after cache clear", () => {
  const viewer = runtimeViewer();
  const mission = emptyMission();
  mission.origin = { lat: 34, lng: -117 };
  const staticAddIds = [];
  let fromDegreesCalls = 0;
  const fromDegrees = Cesium.Cartesian3.fromDegrees;
  Cesium.Cartesian3.fromDegrees = (...args) => {
    fromDegreesCalls += 1;
    return fromDegrees(...args);
  };
  const add = viewer.entities.add.bind(viewer.entities);
  viewer.entities.add = (options) => {
    if (options.id === "ms-draw-plane" || options.id.startsWith("ms-draw-plane-grid-")) staticAddIds.push(options.id);
    return add(options);
  };
  const sync = (cursor) =>
    syncDraftOverlay(
      viewer,
      Cesium,
      mission,
      [],
      "route",
      "polygon",
      cursor,
      false,
      { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
      { type: "all", heightM: 15, clearanceM: 0 },
      0,
      true,
    );

  sync({ x: 1, y: 2 });
  const firstCount = staticAddIds.length;
  const firstPositionCount = fromDegreesCalls;
  const plane = viewer.entities.getById("ms-draw-plane");
  const grid = viewer.entities.getById("ms-draw-plane-grid-x-0");
  const firstCursorPosition = viewer.entities
    .getById("ms-pending-floor-cursor")
    .position.getValue(Cesium.JulianDate.now());
  sync({ x: 3, y: 4 });
  const cursorOnlyPositionCount = fromDegreesCalls;
  assert.ok(firstCount > 1, "initial sync creates the floor and its grid");
  assert.equal(staticAddIds.length, firstCount, "cursor-only sync adds no static floor entities");
  assert.equal(
    cursorOnlyPositionCount - firstPositionCount,
    4,
    "cursor-only sync computes only four dynamic positions",
  );
  assert.equal(viewer.entities.getById("ms-draw-plane"), plane);
  assert.equal(viewer.entities.getById("ms-draw-plane-grid-x-0"), grid);
  assert.ok(
    !Cesium.Cartesian3.equals(
      viewer.entities.getById("ms-pending-floor-cursor").position.getValue(Cesium.JulianDate.now()),
      firstCursorPosition,
    ),
    "dynamic cursor still follows the updated pointer",
  );

  viewer.entities.remove(plane);
  const beforeMissingEntity = fromDegreesCalls;
  sync({ x: 4, y: 5 });
  assert.ok(
    fromDegreesCalls > beforeMissingEntity + 4,
    "a missing cached endpoint invalidates and rebuilds static floor geometry",
  );

  clearDraftOverlayCache(viewer);
  const beforeClear = fromDegreesCalls;
  sync({ x: 5, y: 6 });
  assert.ok(fromDegreesCalls > beforeClear + 4, "clearing the overlay cache recomputes static floor geometry");
  Cesium.Cartesian3.fromDegrees = fromDegrees;
});

test("draft geometry uses installed Cesium properties and preserves Cesium class values", () => {
  const viewer = {
    entities: {
      values: [],
      getById(id) {
        return this.values.find((entity) => entity.id === id);
      },
      add(options) {
        const entity = new Cesium.Entity({ id: options.id });
        this.values.push(entity);
        return entity;
      },
      remove(entity) {
        const index = this.values.indexOf(entity);
        if (index === -1) return false;
        this.values.splice(index, 1);
        return true;
      },
    },
  };
  const sync = beginDraftEntitySync();
  const point = Cesium.Cartesian3.fromDegrees(-117, 34, 8);
  const a = Cesium.Cartesian3.fromDegrees(-117, 34, 8);
  const b = Cesium.Cartesian3.fromDegrees(-117.001, 34, 8);
  const entity = syncDraftEntity(sync, viewer, Cesium, {
    id: "ms-pending-zone-fill",
    position: point,
    polyline: {
      positions: [a, b],
      material: Cesium.Color.RED,
      depthFailMaterial: new Cesium.PolylineDashMaterialProperty({ color: Cesium.Color.RED }),
    },
    polygon: { hierarchy: [a, b, Cesium.Cartesian3.fromDegrees(-117, 34.001, 8)] },
  });
  finishDraftEntitySync(sync, viewer);

  assert.ok(entity.polyline.positions instanceof Cesium.ConstantProperty);
  assert.ok(entity.polygon.hierarchy instanceof Cesium.ConstantProperty);
  assert.ok(entity.polyline.material instanceof Cesium.ColorMaterialProperty);
  assert.ok(entity.polyline.depthFailMaterial instanceof Cesium.PolylineDashMaterialProperty);
  assert.ok(entity.position instanceof Cesium.ConstantPositionProperty);
  assert.ok(entity.polygon.hierarchy.getValue(Cesium.JulianDate.now()) instanceof Cesium.PolygonHierarchy);

  const next = beginDraftEntitySync();
  const updated = syncDraftEntity(next, viewer, Cesium, {
    id: "ms-pending-zone-fill",
    position: b,
    polyline: {
      positions: [b, a],
      material: Cesium.Color.BLUE,
      depthFailMaterial: new Cesium.PolylineDashMaterialProperty({ color: Cesium.Color.BLUE }),
    },
    polygon: { hierarchy: [b, a, point] },
  });
  finishDraftEntitySync(next, viewer);
  assert.equal(updated, entity);
  assert.deepEqual(updated.position.getValue(Cesium.JulianDate.now()), b);
  assert.ok(updated.polygon.hierarchy.getValue(Cesium.JulianDate.now()) instanceof Cesium.PolygonHierarchy);
  assert.deepEqual(updated.polyline.positions.getValue(Cesium.JulianDate.now()), [b, a]);
  assert.ok(updated.polyline.depthFailMaterial instanceof Cesium.PolylineDashMaterialProperty);
  assert.deepEqual(updated.polyline.material.getValue(Cesium.JulianDate.now()).color, Cesium.Color.BLUE);

  const material = updated.polyline.material;
  const depthFailMaterial = updated.polyline.depthFailMaterial;
  const unchanged = beginDraftEntitySync();
  syncDraftEntity(unchanged, viewer, Cesium, {
    id: "ms-pending-zone-fill",
    position: b,
    polyline: {
      positions: [b, a],
      material: Cesium.Color.BLUE,
      depthFailMaterial: new Cesium.PolylineDashMaterialProperty({ color: Cesium.Color.BLUE }),
    },
    polygon: { hierarchy: [b, a, point] },
  });
  finishDraftEntitySync(unchanged, viewer);
  assert.equal(updated.polyline.material, material);
  assert.equal(updated.polyline.depthFailMaterial, depthFailMaterial);
});

test("Area settings reuse ground samples while surface and origin changes invalidate them", () => {
  let sampleCalls = 0;
  const worldPrimitive = { _msSurfaceRole: "world", ready: true, show: true };
  const viewer = {
    entities: {
      values: [],
      getById(id) {
        return this.values.find((entity) => entity.id === id);
      },
      add(options) {
        const entity = new Cesium.Entity({ id: options.id });
        this.values.push(entity);
        return entity;
      },
      remove(entity) {
        const index = this.values.indexOf(entity);
        if (index === -1) return false;
        this.values.splice(index, 1);
        return true;
      },
    },
    scene: {
      sampleHeightSupported: true,
      globe: { show: true, getHeight: () => 0 },
      primitives: { length: 1, get: () => worldPrimitive },
      sampleHeight: () => {
        sampleCalls += 1;
        return 12;
      },
    },
  };
  const mission = { ...emptyMission(), origin: { lat: 34, lng: -117 } };
  const points = [
    { x: 0, y: 0 },
    { x: 80, y: 0 },
    { x: 0, y: 80 },
  ];
  const sync = (settings, cursor, surfaceKey = "surface-a", origin = mission.origin) => {
    syncDraftOverlay(
      viewer,
      Cesium,
      { ...mission, origin },
      points,
      "area",
      "polygon",
      cursor,
      false,
      settings,
      { type: "all", heightM: 15, clearanceM: 0 },
      10,
      false,
      true,
      surfaceKey,
    );
  };
  const firstSettings = { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 };
  sync(firstSettings, { x: 10, y: 10 });
  const fillEntity = viewer.entities.getById("ms-pending-zone-fill");
  const traversalEntity = viewer.entities.getById("ms-pending-area-traversal");
  const fillHierarchy = fillEntity.polygon.hierarchy;
  const firstTraversalPositions = traversalEntity.polyline.positions.getValue(Cesium.JulianDate.now());
  const firstSampleCount = sampleCalls;

  sync({ ...firstSettings, lineSpacingM: 6, orientationDeg: 22 }, { x: 20, y: 25 });
  assert.equal(viewer.entities.getById("ms-pending-zone-fill"), fillEntity);
  assert.equal(viewer.entities.getById("ms-pending-area-traversal"), traversalEntity);
  assert.equal(fillEntity.polygon.hierarchy, fillHierarchy);
  assert.equal(sampleCalls, firstSampleCount);
  assert.notDeepEqual(traversalEntity.polyline.positions.getValue(Cesium.JulianDate.now()), firstTraversalPositions);
  sync({ ...firstSettings, lineSpacingM: 6, orientationDeg: 22 }, { x: 30, y: 40 });
  assert.equal(sampleCalls, firstSampleCount, "cursor candidate must not resample the fixed World ring");

  sync(firstSettings, { x: 20, y: 25 }, "surface-b");
  sync(firstSettings, { x: 20, y: 25 }, "surface-b", { lat: 35, lng: -117 });
  assert.ok(sampleCalls > firstSampleCount);
});

test("Area polygon preview follows the cursor from one point and closes a candidate from two", () => {
  const viewer = {
    entities: {
      values: [],
      getById(id) {
        return this.values.find((entity) => entity.id === id);
      },
      add(options) {
        const entity = new Cesium.Entity({ id: options.id });
        this.values.push(entity);
        return entity;
      },
      remove(entity) {
        const index = this.values.indexOf(entity);
        if (index === -1) return false;
        this.values.splice(index, 1);
        return true;
      },
    },
    scene: {
      sampleHeightSupported: false,
      globe: { show: true, getHeight: () => 0 },
      primitives: { length: 0, get: () => undefined },
    },
  };
  const mission = emptyMission();
  const sync = (points, cursor, { tool = "area", shape = "polygon", closeAtStart = false } = {}) =>
    syncDraftOverlay(
      viewer,
      Cesium,
      mission,
      points,
      tool,
      shape,
      cursor,
      closeAtStart,
      { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
      { type: "all", heightM: 15, clearanceM: 0 },
      10,
      false,
    );

  sync([{ x: 0, y: 0 }], { x: 10, y: 0 });
  const firstEdge = viewer.entities.getById("ms-pending-preview-edge");
  assert.ok(firstEdge, "one placed point should show its cursor edge");
  assert.equal(firstEdge.polyline.positions.getValue(Cesium.JulianDate.now()).length, 2);

  sync([{ x: 0, y: 0 }], { x: 0.05, y: 0 });
  const nearCursor = firstEdge.polyline.positions.getValue(Cesium.JulianDate.now());
  assert.ok(
    !Cesium.Cartesian3.equals(nearCursor[0], nearCursor[1]),
    "single-point hover must not snap within two metres",
  );

  sync([{ x: 0, y: 0 }], { x: 12, y: 2 });
  assert.equal(viewer.entities.getById("ms-pending-preview-edge"), firstEdge);
  const moved = firstEdge.polyline.positions.getValue(Cesium.JulianDate.now());
  assert.notDeepEqual(moved[1], moved[0]);

  sync(
    [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ],
    { x: 5, y: 10 },
  );
  const fixedLine = viewer.entities.getById("ms-pending-line");
  const closingEdge = viewer.entities.getById("ms-pending-area-preview-close");
  const candidateFill = viewer.entities.getById("ms-pending-area-candidate-fill");
  assert.ok(fixedLine);
  assert.ok(closingEdge, "two placed points should show cursor-to-start closure");
  assert.ok(candidateFill, "valid provisional triangle should show a fill");
  const firstFill = candidateFill.polygon.hierarchy.getValue(Cesium.JulianDate.now()).positions;
  const closurePositions = closingEdge.polyline.positions.getValue(Cesium.JulianDate.now());
  assert.equal(closurePositions.length, 2);

  sync(
    [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ],
    { x: 6, y: 12 },
  );
  assert.equal(viewer.entities.getById("ms-pending-line"), fixedLine);
  assert.equal(viewer.entities.getById("ms-pending-area-preview-close"), closingEdge);
  assert.equal(viewer.entities.getById("ms-pending-area-candidate-fill"), candidateFill);
  assert.notDeepEqual(candidateFill.polygon.hierarchy.getValue(Cesium.JulianDate.now()).positions, firstFill);

  const twoPoints = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
  ];
  sync(twoPoints, { x: 10, y: 0 });
  assert.equal(viewer.entities.getById("ms-pending-line"), fixedLine);
  assert.ok(viewer.entities.getById("ms-pending-preview-edge"));
  assert.equal(viewer.entities.getById("ms-pending-area-candidate-fill"), undefined);

  sync(twoPoints, null);
  assert.equal(viewer.entities.getById("ms-pending-line"), fixedLine);
  assert.equal(viewer.entities.getById("ms-pending-preview-edge"), undefined);
  assert.equal(viewer.entities.getById("ms-pending-area-preview-close"), undefined);
  assert.equal(viewer.entities.getById("ms-pending-area-candidate-fill"), undefined);

  const square = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];
  const squareBefore = structuredClone(square);
  sync(square, { x: 5, y: -5 });
  assert.ok(viewer.entities.getById("ms-pending-preview-edge"), "invalid candidates keep the last-to-cursor edge");
  assert.ok(viewer.entities.getById("ms-pending-area-preview-close"), "invalid candidates keep closure feedback");
  assert.equal(viewer.entities.getById("ms-pending-area-candidate-fill"), undefined);

  const priorDocument = global.document;
  global.document = {
    createElement: () => ({ getContext: () => null, toDataURL: () => "data:image/png;base64,test" }),
  };
  try {
    sync(square, { x: 0.5, y: 0.5 }, { closeAtStart: true });
  } finally {
    if (priorDocument === undefined) delete global.document;
    else global.document = priorDocument;
  }
  assert.equal(viewer.entities.getById("ms-pending-area-preview-close"), undefined);
  assert.equal(viewer.entities.getById("ms-pending-area-candidate-fill"), undefined);
  const firstPlaced = viewer.entities.getById("ms-pending-0").position.getValue(Cesium.JulianDate.now());
  const previewEnd = viewer.entities
    .getById("ms-pending-preview-edge")
    .polyline.positions.getValue(Cesium.JulianDate.now())[1];
  const placedGeo = Cesium.Cartographic.fromCartesian(firstPlaced);
  const previewGeo = Cesium.Cartographic.fromCartesian(previewEnd);
  assert.ok(Math.abs(placedGeo.longitude - previewGeo.longitude) < 1e-8);
  assert.ok(Math.abs(placedGeo.latitude - previewGeo.latitude) < 1e-8);
  assert.deepEqual(square, squareBefore, "hovered geometry must not mutate placed points");

  sync(twoPoints, null, { shape: "cylinder" });
  assert.equal(viewer.entities.getById("ms-pending-preview-edge"), undefined);
  assert.equal(viewer.entities.getById("ms-pending-area-preview-close"), undefined);
  assert.equal(viewer.entities.getById("ms-pending-area-candidate-fill"), undefined);

  sync([], null);
  assert.equal(viewer.entities.values.length, 0);
});
