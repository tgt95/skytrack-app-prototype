const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const compileTs = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};
require.extensions[".tsx"] = compileTs;
require.extensions[".ts"] = compileTs;
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) request = path.resolve(__dirname, "../src", request.slice(2));
  return resolveFilename.call(this, request, parent, isMain, options);
};
const {
  createTargetMoveDragController,
  resolveTargetMoveWheelZoomFactor,
} = require("../src/features/studio/target-move-overlay.tsx");
const { createMissionSceneHandle } = require("../src/features/scene/mission-scene-handle.ts");
const {
  installTargetMoveCanvasController,
  isMoveTargetEntityId,
  isMoveTargetScreenHit,
} = require("../src/features/scene/scene-target-move.ts");
const overlaySource = fs.readFileSync(path.join(__dirname, "../src/features/studio/target-move-overlay.tsx"), "utf8");
const actionsSource = fs.readFileSync(
  path.join(__dirname, "../src/features/design/use-target-move-actions.ts"),
  "utf8",
);

const missionFixture = {
  origin: { lat: 0, lng: 0 },
  worldType: "2D",
  takeoffAltM: 0,
  spawn: { x: 0, y: 0 },
  waypoints: [
    { id: "route-wp", seq: 0, x: 0, y: 0, z: 0, routeId: "r1", actions: [] },
    { id: "area-wp", seq: 1, x: 0, y: 0, z: 0, generatedByArea: "a1", actions: [] },
    { id: "avoid-wp", seq: 2, x: 0, y: 0, z: 0, generatedByAvoid: "z1", actions: [] },
  ],
  routes: [{ id: "r1", label: "Route 1" }],
  areas: [
    {
      id: "a1",
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ],
    },
  ],
  avoids: [
    {
      id: "z1",
      shape: "polygon",
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ],
    },
    { id: "c1", shape: "cylinder", center: { x: 0, y: 0 }, radiusM: 5, points: [] },
  ],
};
const fakeCesium = {
  Cartesian2: class Cartesian2 {
    constructor(x, y) {
      this.x = x;
      this.y = y;
    }
  },
  Cartesian3: { fromDegrees: (x, y, z) => ({ x, y, z }) },
  Cartographic: { fromDegrees: (longitude, latitude) => ({ longitude, latitude }) },
};
const fakeViewer = (drillPick = [], project = () => ({ x: 100, y: 100 })) => {
  const canvas = new EventTarget();
  Object.assign(canvas, {
    dataset: {},
    style: {},
    clientWidth: 500,
    clientHeight: 500,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture() {},
    hasPointerCapture: () => false,
    releasePointerCapture() {},
  });
  return {
    canvas,
    isDestroyed: () => false,
    scene: { drillPick: () => drillPick, cartesianToCanvasCoordinates: project, globe: { getHeight: () => 0 } },
  };
};

test("move target entity matching covers route, area and each zone kind", () => {
  assert.equal(isMoveTargetEntityId("ms-route-r1", missionFixture, { kind: "route", id: "r1" }), true);
  assert.equal(isMoveTargetEntityId("ms-route-len-r1-0", missionFixture, { kind: "route", id: "r1" }), true);
  assert.equal(isMoveTargetEntityId("ms-wp-route-wp", missionFixture, { kind: "route", id: "r1" }), true);
  for (const id of ["ms-area-a1", "ms-area-outline-a1", "ms-area-scan-a1", "ms-area-len-a1-0", "ms-wp-area-wp"]) {
    assert.equal(isMoveTargetEntityId(id, missionFixture, { kind: "area", id: "a1" }), true, id);
  }
  for (const kind of ["avoid", "inclusion", "noLanding"]) {
    for (const id of [
      "ms-avoid-z1",
      "ms-avoid-cap-z1",
      "ms-avoid-outline-z1",
      "ms-avoid-top-outline-z1",
      "ms-avoid-z-z1",
      "ms-avoid-height-z1",
      "ms-avoid-base-z1",
      "ms-wp-avoid-wp",
    ]) {
      assert.equal(isMoveTargetEntityId(id, missionFixture, { kind, id: "z1" }), true, `${kind}: ${id}`);
    }
  }
});

test("screen hit checks picked entities, route proximity, area interior and cylinder radius", () => {
  for (const [target, id] of [
    [{ kind: "route", id: "r1" }, "ms-route-r1"],
    [{ kind: "area", id: "a1" }, "ms-area-outline-a1"],
    [{ kind: "avoid", id: "z1" }, "ms-avoid-cap-z1"],
    [{ kind: "inclusion", id: "z1" }, "ms-avoid-outline-z1"],
    [{ kind: "noLanding", id: "z1" }, "ms-avoid-z-z1"],
  ]) {
    const picked = fakeViewer([{ id }]);
    assert.equal(
      isMoveTargetScreenHit(picked, fakeCesium, missionFixture, target, 0, 2, 3, () => null),
      true,
      id,
    );
  }

  const routeViewer = fakeViewer([], () => ({ x: 50, y: 50 }));
  const routeMission = {
    ...missionFixture,
    waypoints: [
      { id: "one", seq: 0, x: 0, y: 0, z: 0, routeId: "r1", actions: [] },
      { id: "two", seq: 1, x: 1, y: 1, z: 0, routeId: "r1", actions: [] },
    ],
  };
  assert.equal(
    isMoveTargetScreenHit(routeViewer, fakeCesium, routeMission, { kind: "route", id: "r1" }, 0, 60, 50, () => null),
    true,
  );
  const areaViewer = fakeViewer([]);
  assert.equal(
    isMoveTargetScreenHit(areaViewer, fakeCesium, missionFixture, { kind: "area", id: "a1" }, 0, 1, 1, () => ({
      x: 5,
      y: 5,
    })),
    true,
  );
  assert.equal(
    isMoveTargetScreenHit(areaViewer, fakeCesium, missionFixture, { kind: "avoid", id: "c1" }, 0, 1, 1, () => ({
      x: 3,
      y: 4,
    })),
    true,
  );
});

test("canvas controller only claims unmodified primary left-drag on the target", () => {
  global.window ??= new EventTarget();
  const viewer = fakeViewer([{ id: "ms-route-r1" }]);
  const events = [];
  const bridge = {
    target: { kind: "route", id: "r1" },
    referenceAltM: 0,
    onDragStart: () => events.push("start"),
    onDragDelta() {},
    onDragEnd: () => events.push("end"),
  };
  const remove = installTargetMoveCanvasController(
    viewer,
    () => ({ x: 0, y: 0 }),
    () => ({ Cesium: fakeCesium, mission: missionFixture, bridge }),
  );
  assert.equal(viewer.canvas.dataset.msTargetMove, "1");
  const fire = (options) => {
    const { type = "pointerdown", ...eventOptions } = options;
    const event = new Event(type, { cancelable: true });
    Object.assign(event, {
      isPrimary: true,
      button: 0,
      pointerId: 1,
      clientX: 10,
      clientY: 10,
      buttons: 1,
      ...eventOptions,
    });
    let stopped = false;
    event.stopImmediatePropagation = () => {
      stopped = true;
    };
    viewer.canvas.dispatchEvent(event);
    return { stopped, prevented: event.defaultPrevented };
  };
  assert.deepEqual(fire({}), { stopped: true, prevented: true });
  fire({ type: "pointerup", button: 0, buttons: 0 });
  for (const options of [{ button: 2 }, { shiftKey: true }, { metaKey: true }, { ctrlKey: true }, { altKey: true }])
    assert.deepEqual(fire(options), { stopped: false, prevented: false });
  const background = fakeViewer([]);
  const removeBackground = installTargetMoveCanvasController(
    background,
    () => ({ x: 0, y: 0 }),
    () => ({ Cesium: fakeCesium, mission: missionFixture, bridge }),
  );
  let backgroundReachedNextListener = false;
  background.canvas.addEventListener("pointerdown", () => {
    backgroundReachedNextListener = true;
  });
  const bgEvent = new Event("pointerdown", { cancelable: true });
  Object.assign(bgEvent, { isPrimary: true, button: 0, pointerId: 2, clientX: 1, clientY: 1 });
  background.canvas.dispatchEvent(bgEvent);
  assert.equal(bgEvent.defaultPrevented, false);
  assert.equal(backgroundReachedNextListener, true);
  removeBackground();
  remove();
  assert.equal(viewer.canvas.dataset.msTargetMove, undefined);
  assert.deepEqual(events, ["start", "end"]);
});

test("target move overlay starts, reports ENU deltas and ends each drag", () => {
  const events = [];
  const bridge = {
    target: { kind: "area", id: "area-1" },
    referenceAltM: 28,
    onDragStart: () => events.push("start"),
    onDragDelta: (dx, dy) => events.push([dx, dy]),
    onDragEnd: () => events.push("end"),
  };
  const drag = createTargetMoveDragController(bridge, (x, y, altitude) => ({ x: x + altitude, y: y - altitude }));
  assert.equal(drag.startDrag(0, 10, 12), true);
  drag.moveDrag(15, 8);
  drag.endDrag();
  assert.deepEqual(events, ["start", [5, -4], "end"]);
});

test("successive target drags calculate independent deltas for cumulative bridge updates", () => {
  const deltas = [];
  let position = { x: 40, y: 12 };
  const bridge = {
    target: { kind: "route", id: "route-1" },
    referenceAltM: 0,
    onDragDelta: (dx, dy) => {
      deltas.push([dx, dy]);
      position = { x: position.x + dx, y: position.y + dy };
    },
  };
  const drag = createTargetMoveDragController(bridge, (x, y) => ({ x, y }));
  drag.startDrag(0, 2, 4);
  drag.moveDrag(7, 9);
  drag.endDrag();
  drag.startDrag(0, 20, 30);
  drag.moveDrag(23, 27);
  drag.endDrag();
  assert.deepEqual(deltas, [
    [5, 5],
    [3, -3],
  ]);
  assert.deepEqual(position, { x: 48, y: 14 });
});

test("non-primary pointer buttons do not start a target move", () => {
  let starts = 0;
  const drag = createTargetMoveDragController(
    { target: { kind: "avoid", id: "avoid-1" }, referenceAltM: 0, onDragStart: () => starts++ },
    () => ({ x: 1, y: 2 }),
  );
  assert.equal(drag.startDrag(2, 1, 2), false);
  drag.moveDrag(8, 9);
  drag.endDrag();
  assert.equal(starts, 0);
});

test("target move wheel zoom follows wheel direction and reversed preference", () => {
  assert.ok(resolveTargetMoveWheelZoomFactor(-100) > 0);
  assert.ok(resolveTargetMoveWheelZoomFactor(100) < 0);
  assert.ok(resolveTargetMoveWheelZoomFactor(-100, "reversed") < 0);
  assert.ok(resolveTargetMoveWheelZoomFactor(100, "reversed") > 0);
  assert.equal(resolveTargetMoveWheelZoomFactor(0), 0);
  assert.equal(resolveTargetMoveWheelZoomFactor(Number.NaN), 0);
  assert.equal(resolveTargetMoveWheelZoomFactor(Number.POSITIVE_INFINITY), 0);
});

test("mission scene handle exposes guarded horizontal plane picking", () => {
  const ref = (current) => ({ current });
  const handle = createMissionSceneHandle({
    viewerRef: ref(null),
    cesiumRef: ref(null),
    fitRef: ref(() => {}),
    missionRef: ref({}),
    worldTerrainTrianglesRef: ref([]),
    planRef: ref(null),
    followDroneYawRef: ref(false),
    followDroneYawStartRef: ref(false),
    followDroneIdRef: ref(null),
    followDroneYawListenersRef: ref(new Set()),
    cameraViewListenersRef: ref(new Set()),
    reducedRef: ref(false),
    clockRef: ref(0),
    topDownRef: ref(() => {}),
    zdragRef: ref(null),
    wpDragRef: ref(null),
    pendingDragRef: ref(null),
    editControlsRef: ref(null),
    abortPendingDrag() {},
    abortWpDrag() {},
    abortZdrag() {},
  });
  assert.equal(typeof handle.pickPlaneEnu, "function");
  assert.equal(handle.pickPlaneEnu(10, 20, 5), null);
});

test("fresh scene handles replace viewer-scoped move listeners before a single drag", () => {
  global.window ??= new EventTarget();
  let drillPicks = 0;
  const viewer = fakeViewer([]);
  viewer.scene.drillPick = () => {
    drillPicks += 1;
    return [{ id: "ms-route-r1" }];
  };
  viewer.scene.mode = 2;
  viewer.scene.requestRender = () => {};
  viewer.scene.globe.ellipsoid = {};
  viewer.scene.globe.getHeight = () => 0;
  viewer.camera = { getPickRay: () => null, pickEllipsoid: () => ({}) };
  viewer.entities = {
    values: [],
    add(entity) {
      this.values.push(entity);
      return entity;
    },
    remove(entity) {
      this.values = this.values.filter((item) => item !== entity);
    },
  };
  const Cesium = {
    ...fakeCesium,
    Color: { WHITE: { withAlpha: (alpha) => ({ alpha }) } },
    PolylineDashMaterialProperty: class {
      constructor(options) {
        Object.assign(this, options);
      }
    },
    ArcType: { NONE: 0 },
    SceneMode: { SCENE2D: 2 },
    Math: { toDegrees: (value) => value },
    Transforms: { eastNorthUpToFixedFrame: () => ({}) },
    Matrix4: { getColumn: () => ({ x: 0, y: 0, z: 1 }) },
    Cartesian4: class Cartesian4 {},
    Cartesian3: class Cartesian3 {
      constructor(x, y, z) {
        Object.assign(this, { x, y, z });
      }
      static fromDegrees(x, y, z) {
        return { x, y, z };
      }
      static normalize(value) {
        return value;
      }
    },
    Cartographic: {
      fromDegrees: (longitude, latitude) => ({ longitude, latitude }),
      fromCartesian: () => ({ longitude: 0, latitude: 0 }),
    },
  };
  const ref = (current) => ({ current });
  const args = {
    viewerRef: ref(viewer),
    cesiumRef: ref(Cesium),
    fitRef: ref(() => {}),
    missionRef: ref({
      origin: { lat: 0, lng: 0 },
      worldType: "2D",
      takeoffAltM: 0,
      spawn: { x: 0, y: 0 },
      waypoints: [],
      routes: [],
      areas: [],
      avoids: [],
    }),
    worldTerrainTrianglesRef: ref([]),
    planRef: ref(null),
    followDroneYawRef: ref(false),
    followDroneYawStartRef: ref(false),
    followDroneIdRef: ref(null),
    followDroneYawListenersRef: ref(new Set()),
    cameraViewListenersRef: ref(new Set()),
    reducedRef: ref(false),
    clockRef: ref(0),
    topDownRef: ref(() => {}),
    zdragRef: ref(null),
    wpDragRef: ref(null),
    pendingDragRef: ref(null),
    editControlsRef: ref(null),
    abortPendingDrag() {},
    abortWpDrag() {},
    abortZdrag() {},
  };
  const events = [];
  const bridge = {
    target: { kind: "route", id: "r1" },
    referenceAltM: 0,
    onDragStart: () => events.push("start"),
    onDragDelta: (dx, dy) => events.push([dx, dy]),
    onDragEnd: () => events.push("end"),
  };
  let handle;
  for (let index = 0; index < 10; index += 1) {
    handle = createMissionSceneHandle(args);
    handle.setTargetMoveBridge(bridge);
    handle.setTargetMoveBridge(null);
  }
  handle = createMissionSceneHandle(args);
  handle.setTargetMoveBridge(bridge);
  const fire = (type, buttons) => {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { isPrimary: true, button: 0, pointerId: 1, clientX: 10, clientY: 10, buttons });
    viewer.canvas.dispatchEvent(event);
  };
  fire("pointerdown", 1);
  fire("pointermove", 1);
  fire("pointerup", 0);
  assert.deepEqual(events, ["start", [0, 0], "end"]);
  assert.equal(drillPicks, 1);
  handle.setTargetMoveBridge(null);
});

test("overlay attaches only on bridge changes and syncs guides on mission changes", () => {
  assert.match(overlaySource, /const onAttachRef = useRef\(onAttachToScene\)/);
  assert.match(overlaySource, /const onSyncGuidesRef = useRef\(onSyncGuides\)/);
  assert.match(overlaySource, /onAttachRef\.current\?\.\(bridge \?\? null\)[\s\S]*?\}, \[bridge\]\)/);
  assert.match(overlaySource, /if \(bridge\) onSyncGuidesRef\.current\?\.\(\)[\s\S]*?\}, \[bridge, mission\]\)/);
  assert.doesNotMatch(overlaySource, /\}, \[bridge, mission, onAttachToScene\]\)/);
  const delta = actionsSource.slice(
    actionsSource.indexOf("const onDragDelta"),
    actionsSource.indexOf("const onDragEnd"),
  );
  assert.match(
    delta,
    /if \(next\.x === currentRef\.current\.moveOffset\.x && next\.y === currentRef\.current\.moveOffset\.y\) return/,
  );
  assert.ok(delta.indexOf("moveOffset.x") < delta.indexOf("setMoveOffset(next)"));
  assert.doesNotMatch(delta, /applyMoveOffset\(next\)/);
});
