const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

const Cesium = require("cesium");
const domain = require("../src/domain/mission-model.ts");
const placementState = require("../src/features/studio/exclusion-placement-state.ts");
const volumeMesh = require("../src/features/scene/exclusion-volume-mesh.ts");
const volumeEdges = require("../src/features/scene/exclusion-volume-edges.ts");
const { getExclusionPickRay } = require("../src/features/scene/scene-surface-pick.ts");
const measurements = require("../src/shared/measurement-units.ts");

const SOURCE = {
  worldId: "world-1",
  revisionId: "2",
  assetId: "asset-1",
  transformKey: "asset-1:0:0:0:0:0:0:1:0",
};

const OTHER_SOURCE = {
  worldId: "world-1",
  revisionId: "3",
  assetId: "asset-1",
  transformKey: "asset-1:0:0:0:0:0:0:1:0",
};

function makeAnchor(x, y, z, identity = SOURCE) {
  return {
    frame: "MISSION_ENU_METERS",
    identity: { ...identity },
    primitiveId: "0/0",
    triangleIndex: 0,
    position: { x, y, z },
    normal: { x: 0, y: 0, z: 1 },
    barycentric: [1, 0, 0],
    distanceM: 10,
    side: "front",
  };
}

function makeBoxMesh(minX, minY, minZ, maxX, maxY, maxZ) {
  return {
    frame: "MISSION_ENU_METERS",
    vertices: [
      { x: minX, y: minY, z: minZ },
      { x: maxX, y: minY, z: minZ },
      { x: maxX, y: maxY, z: minZ },
      { x: minX, y: maxY, z: minZ },
      { x: minX, y: minY, z: maxZ },
      { x: maxX, y: minY, z: maxZ },
      { x: maxX, y: maxY, z: maxZ },
      { x: minX, y: maxY, z: maxZ },
    ],
    // Outward CCW winding
    indices: [
      0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
    ],
  };
}

function loadTsx(relativePath, unitSystem = "metric", stubs = {}) {
  const filename = path.resolve(__dirname, "..", relativePath);
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalLoad = Module._load;
  const cache = new Map();
  const compile = (file) => {
    if (cache.has(file)) return cache.get(file);
    const mod = new Module(file, module);
    mod.filename = file;
    mod.paths = Module._nodeModulePaths(path.dirname(file));
    cache.set(file, mod.exports);
    mod._compile(
      ts.transpileModule(fs.readFileSync(file, "utf8"), {
        fileName: file,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
          jsx: ts.JsxEmit.ReactJSX,
        },
      }).outputText,
      file,
    );
    cache.set(file, mod.exports);
    return mod.exports;
  };
  Module._load = function (request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
    if (request === "@/shared/measurement-units") return { ...measurements, useMeasurementSystem: () => unitSystem };
    if (request === "@phosphor-icons/react") {
      return new Proxy({}, { get: (_, name) => () => React.createElement("svg", { "data-icon": String(name) }) });
    }
    if (request.startsWith("@/")) {
      const base = path.resolve(__dirname, "../src", request.slice(2));
      for (const candidate of [`${base}.tsx`, `${base}.ts`, base]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return compile(candidate);
      }
    }
    if (request.startsWith(".") && parent?.filename) {
      const base = path.resolve(path.dirname(parent.filename), request);
      for (const candidate of [`${base}.tsx`, `${base}.ts`, base]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return compile(candidate);
      }
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return compile(filename);
  } finally {
    Module._load = originalLoad;
  }
}

test("exclusion-placement-state defaults to Snap and Offset gap 2 m, preserves anchors on mode switch", () => {
  let state = placementState.createInitialExclusionDraft(SOURCE);
  assert.equal(state.mode, "surface");
  assert.equal(state.minimumGapM, 2);
  assert.equal(state.status, "idle");

  const a0 = makeAnchor(0.1234, 0.5678, 12.3456);
  const a1 = makeAnchor(4.1234, 0.5678, 12.5);
  const a2 = makeAnchor(4.1234, 4.5678, 12.75);
  for (const anchor of [a0, a1, a2]) {
    const res = placementState.appendExclusionDraftAnchor(state, anchor, SOURCE);
    assert.equal(res.ok, true);
    state = res.state;
  }
  assert.equal(state.anchors.length, 3);
  assert.equal(state.status, "resolving");
  assert.equal(state.anchors[0].position.x, 0.1234, "anchors keep exact precision without 0.1 m rounding");

  const switched = placementState.switchExclusionDraftMode(state, "offset");
  assert.equal(switched.mode, "offset");
  assert.equal(switched.minimumGapM, 2);
  assert.deepEqual(switched.anchors, state.anchors);
  assert.equal(switched.status, "resolving");
  assert.equal(switched.resolved, null);

  const gapUpdated = placementState.setExclusionDraftMinimumGap(switched, -5);
  assert.equal(gapUpdated.minimumGapM, 0);
  const backSnap = placementState.switchExclusionDraftMode(gapUpdated, "surface");
  assert.equal(backSnap.mode, "surface");
  assert.equal(backSnap.minimumGapM, 0);
  assert.deepEqual(backSnap.anchors, []);
  assert.equal(backSnap.status, "idle");
  assert.equal(backSnap.resolved, null);
  assert.equal(backSnap.diagnostic, null);
});

test("appendExclusionDraftAnchor rejects stale identity without corrupting anchors", () => {
  let state = placementState.createInitialExclusionDraft(SOURCE);
  state = placementState.appendExclusionDraftAnchor(state, makeAnchor(0, 0, 1, SOURCE), SOURCE).state;
  const stale = placementState.appendExclusionDraftAnchor(state, makeAnchor(2, 0, 1, OTHER_SOURCE), SOURCE);
  assert.equal(stale.ok, false);
  assert.equal(stale.state.status, "stale");
  assert.equal(stale.state.anchors.length, 1);
  assert.match(stale.state.diagnostic.message, /different World revision/);
});

test("buildExclusionPlacementRecord produces a validated record passing validateExclusionPlacementRecord", () => {
  const anchors = [makeAnchor(0, 0, 2), makeAnchor(4, 0, 2), makeAnchor(0, 4, 2)];
  const points = anchors.map((a) => ({ x: a.position.x, y: a.position.y }));
  const heightM = 10;
  const key = domain.placementInputKey(
    { points, heightM },
    { mode: "offset", minimumGapM: 2, source: SOURCE, anchors },
  );
  const mesh = makeBoxMesh(0, 0, 4, 4, 4, 14);
  const state = {
    mode: "offset",
    minimumGapM: 2,
    source: SOURCE,
    anchors,
    status: "ready",
    resolved: { key, mesh, bottomZ: 4, topZ: 14 },
    diagnostic: null,
  };
  const built = placementState.buildExclusionPlacementRecord(points, heightM, state);
  assert.equal(built.ok, true);
  assert.equal(built.placement.resolved.key, key);
  const revalidated = domain.validateExclusionPlacementRecord(built.placement, {
    points,
    heightM,
    shape: "polygon",
    zoneKind: "exclusion",
  });
  assert.equal(revalidated.ok, true);
});

test("canCommitExclusionPlacement and canSaveEditedAvoidZone gate every blocked state", () => {
  const base = placementState.createInitialExclusionDraft(SOURCE);
  assert.equal(placementState.canCommitExclusionPlacement(base, true, false).ok, true, "non-World keeps legacy flow");
  assert.equal(placementState.canCommitExclusionPlacement(base, false, false).ok, false);

  for (const status of ["loading", "resolving", "stale", "collision", "error"]) {
    const gate = placementState.canCommitExclusionPlacement(
      {
        ...base,
        status,
        diagnostic: { code: status === "collision" ? "OTHER_LAYER_COLLISION" : "ERR", message: "blocked" },
      },
      true,
      true,
    );
    assert.equal(gate.ok, false, `must block commit during ${status}`);
    assert.ok(gate.reason && gate.reason.length > 0);
  }

  const legacyZone = {
    id: "z1",
    label: "Legacy",
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 2 },
    ],
    heightM: 15,
  };
  const legacyEdit = placementState.initialEditPlacementState(legacyZone);
  assert.equal(legacyEdit.mode, null, "legacy zones stay legacy until explicit mode choice");
  assert.equal(placementState.canSaveEditedAvoidZone(legacyZone, legacyEdit).ok, true);
  assert.equal(placementState.exclusionZoneBadgeLabel(legacyZone), null);

  assert.equal(
    placementState.canSaveEditedAvoidZone(legacyZone, {
      mode: "offset",
      minimumGapM: 2,
      status: "collision",
      diagnostic: { code: "OTHER_LAYER_COLLISION", message: "Hits roof above." },
      resolved: null,
    }).ok,
    false,
  );
  assert.equal(placementState.exclusionPlacementStatusFromDiagnostic("OTHER_LAYER_COLLISION"), "collision");
  assert.equal(placementState.exclusionPlacementStatusFromDiagnostic("STALE_WORLD"), "stale");
  assert.equal(placementState.exclusionPlacementStatusFromDiagnostic("INVALID_FOOTPRINT"), "error");
});

test("exclusion draft marker and line points share exact 3D coordinates (zero +1 m divergence)", () => {
  const rawHit = { x: 1.25, y: -3.5, z: 14.82 };
  const fallbackPoint = { x: 5, y: 6 };
  const markerHit = volumeMesh.exclusionDraftPointEnu(rawHit, 2);
  const lineHit = volumeMesh.exclusionDraftPointEnu(rawHit, 2);
  assert.equal(volumeMesh.exclusionDraftPointsMatch(markerHit, lineHit), true);
  assert.equal(markerHit.z, 14.82);
  assert.equal(
    volumeMesh.exclusionDraftPointsMatch(volumeMesh.exclusionDraftPointEnu(fallbackPoint, 2), { x: 5, y: 6, z: 2 }),
    true,
  );

  const origin = { lat: 34.0511, lng: -117.1645 };
  const fakeCesium = Cesium;
  const renderedHeight = (p) => p.z;
  const linePositions = volumeMesh.resolveDraftLinePositions(
    fakeCesium,
    origin,
    [rawHit, fallbackPoint],
    "avoid",
    2,
    3,
    true,
    renderedHeight,
  );
  const marker0 = volumeMesh.exclusionDraftPointCartesian(fakeCesium, origin, rawHit, 2, true, renderedHeight);
  const marker1 = volumeMesh.exclusionDraftPointCartesian(fakeCesium, origin, fallbackPoint, 2, true, renderedHeight);
  assert.equal(Cesium.Cartesian3.distance(marker0, linePositions[0]), 0);
  assert.equal(Cesium.Cartesian3.distance(marker1, linePositions[1]), 0);
});

test("surfaceEnuToCartesian matches geodeticToSurfaceEnu / createWorldModelFrame and extracts solid buffers cleanly", () => {
  const origin = { lat: 34.0511, lng: -117.1645 };
  const sampleEnu = { x: 150, y: -80, z: 25 };
  const cartesian = volumeMesh.surfaceEnuToCartesian(Cesium, origin, sampleEnu);
  const carto = Cesium.Cartographic.fromCartesian(cartesian, Cesium.Ellipsoid.WGS84);
  const roundTrip = domain.geodeticToSurfaceEnu(
    (carto.longitude * 180) / Math.PI,
    (carto.latitude * 180) / Math.PI,
    carto.height,
    origin,
  );
  assert.ok(Math.hypot(roundTrip.x - sampleEnu.x, roundTrip.y - sampleEnu.y, roundTrip.z - sampleEnu.z) < 1e-4);

  const mesh = makeBoxMesh(0, 0, 0, 2, 3, 4);
  const snapshotBefore = JSON.stringify(mesh);
  const buffers = volumeMesh.extractExclusionMeshPositions(mesh, origin, (o, pt) =>
    volumeMesh.surfaceEnuToCartesian(Cesium, o, pt),
  );
  assert.equal(buffers.vertexCount, 8);
  assert.equal(buffers.triangleCount, 12);
  assert.equal(buffers.positions.length, 24);
  assert.equal(buffers.indices instanceof Uint16Array, true);
  assert.equal(volumeMesh.extractExclusionCreaseEdges(mesh).length, 24, "box has 12 sharp crease edges (24 indices)");
  assert.equal(JSON.stringify(mesh), snapshotBefore, "mesh extraction must never mutate input mesh");

  assert.notEqual(volumeMesh.worldTransformKey({ assetId: "a" }), volumeMesh.worldTransformKey({ assetId: "b" }));
});

test("paired Exclusion prisms render four pillars and closed rims, then prune tagged edge primitives", () => {
  const primitives = [];
  const viewer = {
    scene: {
      primitives: {
        add(value) {
          primitives.push(value);
          return value;
        },
        remove(value) {
          const index = primitives.indexOf(value);
          if (index >= 0) primitives.splice(index, 1);
        },
        get length() {
          return primitives.length;
        },
        get(index) {
          return primitives[index];
        },
      },
    },
  };
  class PolylineCollection {
    constructor() {
      this.lines = [];
    }
    add(line) {
      this.lines.push(line);
      return line;
    }
  }
  class Primitive {
    constructor(options) {
      this.options = options;
    }
  }
  class GeometryInstance {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  class PerInstanceColorAppearance {
    constructor(options) {
      this.options = options;
    }
  }
  class Geometry {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  class GeometryAttribute {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  const FakeCesium = {
    PolylineCollection,
    Material: { fromType: (_type, uniforms) => ({ uniforms }) },
    Cartesian3: Cesium.Cartesian3,
    ArcType: { NONE: 0 },
    Primitive,
    GeometryInstance,
    PerInstanceColorAppearance,
    Geometry,
    GeometryAttribute,
    ComponentDatatype: { DOUBLE: 1 },
    PrimitiveType: { LINES: 2 },
    ColorGeometryInstanceAttribute: { fromColor: (color) => color },
    BoundingSphere: { fromVertices: () => ({}) },
  };
  const mesh = makeBoxMesh(0, 0, 0, 4, 4, 8);
  const color = {
    alpha: 1,
    withAlpha(alpha) {
      return { alpha };
    },
  };
  volumeEdges.addExclusionVolumeEdges({
    viewer,
    Cesium: FakeCesium,
    mesh,
    positions: new Float64Array(24),
    outlineColor: color,
    role: "exclusion-volume-committed",
    surfaceId: "pillars",
    key: "mesh-v1",
  });
  assert.equal(primitives.length, 1);
  const lines = primitives[0].lines;
  assert.deepEqual(
    lines.map((line) => line.width),
    [1, 1, 1, 1, 1, 1],
  );
  assert.deepEqual(
    lines.map((line) => line.material.uniforms.color.alpha),
    [1, 1, 1, 1, 0.95, 0.95],
  );
  assert.deepEqual(
    lines.slice(0, 4).map((line) => line.positions.length),
    [2, 2, 2, 2],
  );
  for (const loop of lines.slice(4)) {
    const points = loop.positions;
    assert.equal(points.length, 5);
    assert.deepEqual(points[0], points.at(-1), "each polygon rim closes on its first vertex without face diagonals");
  }
  assert.ok(
    primitives.every(
      (primitive) =>
        primitive._msSurfaceRole === "exclusion-volume-committed" &&
        primitive._msSurfaceId === "pillars" &&
        primitive._msSurfaceKey === "mesh-v1",
    ),
  );
  volumeMesh.pruneExclusionVolumePrimitives(viewer, "exclusion-volume-committed", new Set());
  assert.equal(primitives.length, 0);
  volumeEdges.addExclusionVolumeEdges({
    viewer,
    Cesium: FakeCesium,
    mesh,
    positions: new Float64Array(24),
    outlineColor: color,
    role: "exclusion-volume-draft",
    surfaceId: "draft",
    key: "mesh-v2",
  });
  volumeMesh.clearExclusionVolumePrimitives(viewer, "exclusion-volume-draft");
  assert.equal(primitives.length, 0, "clear removes every tagged rim and pillar primitive");
});

test("open Exclusion drafting keeps background resolution but suppresses the 3D draft box", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/features/studio/use-exclusion-placement-resolver.ts"),
    "utf8",
  );
  assert.match(source, /draftPreview:\s*null/);
  assert.match(source, /draft\.anchors\.length < 3/);
  assert.match(source, /\.resolvePlacement\(\{/);
});

test("SceneActionAlert can render safely with the scene validation toast host", () => {
  const { SceneActionAlert } = loadTsx("src/features/studio/scene-action-alert.tsx", "metric");
  assert.doesNotThrow(() =>
    renderToStaticMarkup(React.createElement(SceneActionAlert, { message: "Take-off is inside an Exclusion zone." })),
  );
  const source = fs.readFileSync("src/features/studio/scene-action-alert.tsx", "utf8");
  assert.match(source, /createToastManager/);
  assert.match(source, /notifySceneValidation/);
  assert.match(source, /<ToastHost/);
});

test("Exclusion edge renderer falls back to PrimitiveType.LINES without PolylineCollection", () => {
  const primitives = [];
  const viewer = { scene: { primitives: { add: (value) => primitives.push(value) } } };
  class Primitive {
    constructor(options) {
      this.options = options;
    }
  }
  class GeometryInstance {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  class PerInstanceColorAppearance {
    constructor(options) {
      this.options = options;
    }
  }
  class Geometry {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  class GeometryAttribute {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  const FakeCesium = {
    Primitive,
    GeometryInstance,
    PerInstanceColorAppearance,
    Geometry,
    GeometryAttribute,
    ComponentDatatype: { DOUBLE: 1 },
    PrimitiveType: { LINES: 7 },
    ColorGeometryInstanceAttribute: { fromColor: (color) => color },
    BoundingSphere: { fromVertices: () => ({}) },
  };
  const color = { alpha: 1 };
  volumeEdges.addExclusionVolumeEdges({
    viewer,
    Cesium: FakeCesium,
    mesh: makeBoxMesh(0, 0, 0, 4, 4, 8),
    positions: new Float64Array(24),
    outlineColor: color,
    role: "exclusion-volume-draft",
    surfaceId: "fallback",
    key: "v1",
  });
  assert.equal(primitives.length, 1);
  assert.equal(primitives[0].options.geometryInstances.geometry.primitiveType, 7);
  assert.equal(primitives[0]._msSurfaceId, "fallback");
  volumeEdges.addExclusionVolumeEdges({
    viewer,
    Cesium: FakeCesium,
    mesh: {
      frame: "MISSION_ENU_METERS",
      vertices: [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 },
        { x: 0, y: 1, z: 0 },
      ],
      indices: [0, 1, 2],
    },
    positions: new Float64Array(9),
    outlineColor: color,
    role: "exclusion-volume-draft",
    surfaceId: "non-paired",
    key: "v2",
  });
  assert.equal(
    primitives[1].options.geometryInstances.geometry.primitiveType,
    7,
    "non-paired meshes keep crease-line fallback",
  );
});

test("ensureExclusionVolumePrimitive tags fill and all paired-prism edge primitives", () => {
  const primitives = [];
  const collection = {
    add(value) {
      primitives.push(value);
      return value;
    },
    remove(value) {
      const index = primitives.indexOf(value);
      if (index >= 0) primitives.splice(index, 1);
    },
    get length() {
      return primitives.length;
    },
    get(index) {
      return primitives[index];
    },
  };
  class PolylineCollection {
    constructor() {
      this.lines = [];
    }
    add(line) {
      this.lines.push(line);
      return line;
    }
  }
  class Primitive {
    constructor(options) {
      this.options = options;
    }
  }
  class GeometryInstance {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  class PerInstanceColorAppearance {
    constructor(options) {
      this.options = options;
    }
  }
  class Geometry {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  class GeometryAttribute {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  const FakeCesium = {
    ...Cesium,
    PolylineCollection,
    Material: { fromType: (_type, uniforms) => ({ uniforms }) },
    Primitive,
    GeometryInstance,
    PerInstanceColorAppearance,
    Geometry,
    GeometryAttribute,
    ColorGeometryInstanceAttribute: { fromColor: (color) => color },
    BoundingSphere: { fromVertices: () => ({}) },
  };
  const viewer = { scene: { primitives: collection } };
  const mesh = makeBoxMesh(0, 0, 0, 4, 4, 8);
  assert.equal(
    volumeMesh.ensureExclusionVolumePrimitive({
      viewer,
      Cesium: FakeCesium,
      role: "exclusion-volume-committed",
      surfaceId: "ensure-paired",
      mesh,
      origin: { lat: 34.05, lng: -117.16 },
      color: Cesium.Color.BLUE,
      outlineColor: Cesium.Color.YELLOW,
      meshKey: "paired-key",
    }),
    true,
  );
  assert.equal(primitives.length, 2, "one translucent fill plus one immediate-mode edge collection");
  assert.equal(primitives[1].lines.length, 6, "the edge collection contains four pillars and two closed rims");
  assert.ok(primitives.every((primitive) => primitive._msSurfaceId === "ensure-paired" && primitive._msSurfaceKey));
  volumeMesh.clearExclusionVolumePrimitives(viewer, "exclusion-volume-committed");
  assert.equal(primitives.length, 0);
});

test("getExclusionPickRay converts Cesium ECEF ray into normalized mission ENU meters", () => {
  const origin = { lat: 34.0511, lng: -117.1645 };
  const enuOrigin = Cesium.Cartesian3.fromDegrees(origin.lng, origin.lat, 0);
  const enuFrame = Cesium.Transforms.eastNorthUpToFixedFrame(enuOrigin);
  const rayOrigin = Cesium.Matrix4.multiplyByPoint(
    enuFrame,
    new Cesium.Cartesian3(10, -20, 50),
    new Cesium.Cartesian3(),
  );
  const rayDir = Cesium.Matrix4.multiplyByPointAsVector(
    enuFrame,
    new Cesium.Cartesian3(0, 3, -4),
    new Cesium.Cartesian3(),
  );
  const ray = new Cesium.Ray(rayOrigin, rayDir);

  const result = getExclusionPickRay(Cesium, origin, ray);
  assert.ok(result);
  assert.ok(Math.hypot(result.origin.x - 10, result.origin.y + 20, result.origin.z - 50) < 1e-6);
  assert.ok(Math.hypot(result.direction.x, result.direction.y - 0.6, result.direction.z + 0.8) < 1e-6);
  assert.equal(getExclusionPickRay(Cesium, origin, undefined), null);
});

test("SSR ZoneDraftPanel follows ui-contract section order, gates Add, hides XYZ & disclaimers", () => {
  const { ZoneDraftPanel } = loadTsx("src/features/design/drawing/zone-draft-panel.tsx");
  const snapHtml = renderToStaticMarkup(
    React.createElement(ZoneDraftPanel, {
      kind: "avoid",
      shape: "polygon",
      pointCount: 3,
      canCommit: false,
      area: { lineSpacingM: 2, orientationDeg: 0, paddingM: 0 },
      avoid: { type: "obstacle", heightM: 15, clearanceM: 2 },
      onAreaChange() {},
      onAvoidChange() {},
      onShapeChange() {},
      onCommit() {},
      onCancel() {},
      exclusionPlacement: {
        mode: "surface",
        minimumGapM: 2,
        floorAltitudeM: 8,
        status: "resolving",
        statusMessage: "Resolving surface placement volume...",
        onModeChange() {},
        onMinimumGapChange() {},
        onFloorAltitudeChange() {},
      },
    }),
  );
  assert.match(snapHtml, /Footprint shape/);
  assert.match(snapHtml, /data-slot="toggle-group"/);
  assert.doesNotMatch(snapHtml, /role="tablist"/);
  assert.match(snapHtml, /Exclusion type/);
  assert.match(snapHtml, /aria-pressed="true"/);
  assert.match(snapHtml, /aria-pressed="false"/);
  assert.match(snapHtml, /Attach to surface/);
  assert.match(snapHtml, /Base follows 3D ground, roofs, or trees\./);
  assert.doesNotMatch(snapHtml, /Floor altitude/);
  assert.match(snapHtml, /Exclusion type/);
  assert.match(snapHtml, /data-slot="field"/);
  assert.doesNotMatch(snapHtml, /Minimum gap/);
  assert.match(snapHtml, /Resolving surface placement volume\.\.\./);
  assert.match(snapHtml, /data-testid="ms-exclusion-placement-status"/);
  assert.equal((snapHtml.match(/data-testid="ms-exclusion-placement-status"/g) || []).length, 1);
  assert.ok(snapHtml.indexOf("Resolving surface placement volume") < snapHtml.indexOf("Footprint shape"));
  assert.match(snapHtml, /<button[^>]*disabled=""[^>]*>Add<\/button>/);
  assert.doesNotMatch(snapHtml, /axis="[XYZ]"|prototype|demo|not live/i);

  const offsetHtml = renderToStaticMarkup(
    React.createElement(ZoneDraftPanel, {
      kind: "avoid",
      shape: "polygon",
      pointCount: 4,
      canCommit: false,
      area: { lineSpacingM: 2, orientationDeg: 0, paddingM: 0 },
      avoid: { type: "privacy", heightM: 15, clearanceM: 2 },
      onAreaChange() {},
      onAvoidChange() {},
      onShapeChange() {},
      onCommit() {},
      onCancel() {},
      exclusionPlacement: {
        mode: "offset",
        minimumGapM: 2,
        floorAltitudeM: 12.5,
        status: "collision",
        statusMessage: "Offset volume intersects another World layer.",
        onModeChange() {},
        onMinimumGapChange() {},
        onFloorAltitudeChange() {},
      },
    }),
  );
  const idxMode = offsetHtml.indexOf("Attach to surface");
  const idxFloor = offsetHtml.indexOf("Floor altitude");
  const idxType = offsetHtml.indexOf("Obstacle");
  const idxHeight = offsetHtml.indexOf("Zone height");
  const idxClearance = offsetHtml.indexOf("Flight clearance");
  assert.ok(
    idxMode > -1 && idxMode < idxFloor && idxFloor < idxType && idxType < idxHeight && idxHeight < idxClearance,
  );
  assert.match(offsetHtml, /Flat base at the floor altitude below or set on the ruler\./);
  assert.match(offsetHtml, /Exclusion type/);
  assert.doesNotMatch(offsetHtml, /Minimum gap/);
  assert.match(offsetHtml, /role="alert"/);

  const areaHtml = renderToStaticMarkup(
    React.createElement(ZoneDraftPanel, {
      kind: "area",
      shape: "polygon",
      pointCount: 0,
      canCommit: false,
      area: { lineSpacingM: 2, orientationDeg: 0, paddingM: 0 },
      avoid: { type: "obstacle", heightM: 15, clearanceM: 2 },
      onAreaChange() {},
      onAvoidChange() {},
      onShapeChange() {},
      onCommit() {},
      onCancel() {},
    }),
  );
  assert.match(areaHtml, /Line spacing/);
  assert.match(areaHtml, /Footprint shape/);
  assert.match(areaHtml, /data-slot="toggle-group"/);
  assert.match(areaHtml, /aria-pressed="true"/);
  assert.match(areaHtml, /aria-pressed="false"/);
  assert.doesNotMatch(areaHtml, /role="tablist"/);
  assert.match(areaHtml, /Click the scene to place at least 3 boundary points\./);
  assert.doesNotMatch(areaHtml, /Choose Polygon,/);
  assert.match(areaHtml, /data-icon="PolygonIcon"[\s\S]*Polygon/);
  assert.match(areaHtml, /data-icon="CylinderIcon"[\s\S]*Cylinder/);
  assert.doesNotMatch(areaHtml, /Placement mode/);
  const mapOverlays = fs.readFileSync("src/features/studio/studio-map-overlays.tsx", "utf8");
  assert.doesNotMatch(mapOverlays, /Exclusion-zone footprint shape|<ToolbarButton[\s\S]*Polygon[\s\S]*Cylinder/);
  assert.doesNotMatch(mapOverlays, /ms-drawbar/);

  const inclusionHtml = renderToStaticMarkup(
    React.createElement(ZoneDraftPanel, {
      kind: "inclusion",
      shape: "polygon",
      pointCount: 0,
      canCommit: false,
      area: { lineSpacingM: 2, orientationDeg: 0, paddingM: 0 },
      avoid: { type: "obstacle", heightM: 15, clearanceM: 2 },
      onAreaChange() {},
      onAvoidChange() {},
      onShapeChange() {},
      onCommit() {},
      onCancel() {},
      exclusionPlacement: {
        mode: "offset",
        minimumGapM: 2,
        floorAltitudeM: 4,
        status: "idle",
        onModeChange() {},
        onMinimumGapChange() {},
        onFloorAltitudeChange() {},
      },
    }),
  );
  assert.match(inclusionHtml, /Drone stays inside this box\. Click the scene to place at least 3 boundary points\./);
  assert.match(inclusionHtml, /Attach to surface/);
  assert.match(inclusionHtml, /Floor altitude/);
  assert.match(inclusionHtml, /Zone height/);
  assert.match(inclusionHtml, /data-slot="toggle-group"/);
  assert.match(inclusionHtml, /aria-pressed="true"/);
  assert.match(inclusionHtml, /aria-pressed="false"/);
  assert.doesNotMatch(inclusionHtml, /role="tablist"/);
  assert.doesNotMatch(inclusionHtml, /Exclusion type|Flight clearance/);
});

test("SSR ZoneDraftPanel exposes placement controls for Exclusion and Inclusion cylinders", () => {
  const { ZoneDraftPanel } = loadTsx("src/features/design/drawing/zone-draft-panel.tsx");
  for (const kind of ["avoid", "inclusion"]) {
    const render = (mode) =>
      renderToStaticMarkup(
        React.createElement(ZoneDraftPanel, {
          kind,
          shape: "cylinder",
          pointCount: 0,
          canCommit: false,
          area: { lineSpacingM: 2, orientationDeg: 0, paddingM: 0 },
          avoid: { type: "obstacle", heightM: 15, clearanceM: 2 },
          onAreaChange() {},
          onAvoidChange() {},
          onShapeChange() {},
          onCommit() {},
          onCancel() {},
          exclusionPlacement: {
            mode,
            minimumGapM: 2,
            floorAltitudeM: 12.5,
            status: "idle",
            onModeChange() {},
            onMinimumGapChange() {},
            onFloorAltitudeChange() {},
          },
        }),
      );
    assert.match(render("surface"), /Attach to surface/);
    assert.match(render("offset"), /Attach to surface/);
    assert.match(render("offset"), /Floor altitude/);
  }
});

test("SSR AvoidEditPanel and AvoidInspectorCard preserve current placement display", () => {
  const { AvoidEditPanel } = loadTsx("src/features/design/panels/avoid-edit-panel.tsx");
  const AvoidInspectorCard = loadTsx("src/features/design/panels/avoid-inspector-card.tsx").default;
  const { FlightZoneCard } = loadTsx("src/features/design/panels/flight-zone-card.tsx");

  const legacyZone = {
    id: "avoid-1",
    label: "Exclusion 1",
    points: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
    ],
    type: "obstacle",
    heightM: 15,
    clearanceM: 2,
  };
  const legacyEditHtml = renderToStaticMarkup(
    React.createElement(AvoidEditPanel, {
      draft: legacyZone,
      placement: {
        mode: null,
        minimumGapM: 2,
        status: "idle",
        statusMessage: "Legacy zone. Choose a placement mode to switch to 3D surface placement.",
        canSave: true,
        onModeChange() {},
        onMinimumGapChange() {},
      },
      onDraftChange() {},
      onCancel() {},
      onCommit() {},
    }),
  );
  assert.match(legacyEditHtml, /Attach to surface/);
  assert.doesNotMatch(legacyEditHtml, /Floor altitude/);
  assert.match(legacyEditHtml, /Exclusion type/);
  assert.match(legacyEditHtml, /data-slot="toggle-group"/);
  assert.match(legacyEditHtml, /aria-pressed="true"/);
  assert.match(legacyEditHtml, /aria-pressed="false"/);
  assert.doesNotMatch(legacyEditHtml, /role="tablist"/);
  assert.match(legacyEditHtml, /data-slot="field"/);
  assert.match(
    legacyEditHtml,
    /Choose whether this is a static physical obstacle or a people\/privacy exclusion zone\./,
  );
  assert.doesNotMatch(legacyEditHtml, /Minimum gap/);
  assert.equal((legacyEditHtml.match(/aria-pressed="true"/g) ?? []).length, 1, "only Obstacle pressed; mode is null");
  assert.doesNotMatch(legacyEditHtml, /<button[^>]*disabled=""[^>]*>Save changes<\/button>/);

  const collisionEditHtml = renderToStaticMarkup(
    React.createElement(AvoidEditPanel, {
      draft: legacyZone,
      placement: {
        mode: "offset",
        minimumGapM: 2,
        floorAltitudeM: 3,
        status: "collision",
        statusMessage: "Offset volume intersects another World layer.",
        canSave: false,
        onModeChange() {},
        onMinimumGapChange() {},
        onFloorAltitudeChange() {},
      },
      onDraftChange() {},
      onCancel() {},
      onCommit() {},
    }),
  );
  assert.doesNotMatch(collisionEditHtml, /Minimum gap/);
  assert.match(collisionEditHtml, /Floor altitude/);
  assert.match(collisionEditHtml, /<button[^>]*disabled=""[^>]*>Save changes<\/button>/);
  assert.match(collisionEditHtml, /role="alert"/);

  const inclusionEditHtml = renderToStaticMarkup(
    React.createElement(AvoidEditPanel, {
      draft: { ...legacyZone, zoneKind: "inclusion", label: "Inclusion 1" },
      placement: {
        mode: "offset",
        minimumGapM: 2,
        floorAltitudeM: 7,
        status: "idle",
        canSave: true,
        onModeChange() {},
        onMinimumGapChange() {},
        onFloorAltitudeChange() {},
      },
      onDraftChange() {},
      onCancel() {},
      onCommit() {},
    }),
  );
  assert.match(inclusionEditHtml, /Edit inclusion zone/);
  assert.match(inclusionEditHtml, /Attach to surface/);
  assert.match(inclusionEditHtml, /Floor altitude/);
  assert.match(inclusionEditHtml, /Zone height/);
  assert.doesNotMatch(inclusionEditHtml, /Exclusion type|Flight clearance/);

  const inclusionCardHtml = renderToStaticMarkup(
    React.createElement(FlightZoneCard, {
      zone: { ...legacyZone, zoneKind: "inclusion", heightM: 24 },
      onEdit() {},
      onDelete() {},
    }),
  );
  assert.match(inclusionCardHtml, /class="ms-route-head[^"]*"[\s\S]*?class="ms-route-actions/);
  assert.match(inclusionCardHtml, /aria-label="Edit Exclusion 1"[^>]*title="Edit zone"/);
  assert.match(inclusionCardHtml, /aria-label="Delete Exclusion 1"[^>]*title="Delete zone"/);
  assert.doesNotMatch(inclusionCardHtml, /<button[^>]*>\s*(?:Edit|Delete) zone\s*<\/button>/);
  assert.match(inclusionCardHtml, /green height\/base handle when placed to adjust the 24 m height/);
  const noLandingCardHtml = renderToStaticMarkup(
    React.createElement(FlightZoneCard, {
      zone: { ...legacyZone, zoneKind: "noLanding" },
      onEdit() {},
      onDelete() {},
    }),
  );
  assert.match(noLandingCardHtml, /class="ms-route-head[^"]*"[\s\S]*?class="ms-route-actions/);
  assert.doesNotMatch(noLandingCardHtml, /aria-label="Edit /);
  assert.match(noLandingCardHtml, /aria-label="Delete Exclusion 1"[^>]*title="Delete zone"/);
  assert.doesNotMatch(noLandingCardHtml, /<button[^>]*>\s*Delete zone\s*<\/button>/);
  const designPanel = fs.readFileSync("src/features/design/design-panel.tsx", "utf8");
  assert.match(
    designPanel,
    /onEdit=\{zoneKindOf\(zone\) === "inclusion" \? \(\) => startAvoidEdit\(zone\) : undefined\}/,
  );

  const legacyCardHtml = renderToStaticMarkup(
    React.createElement(AvoidInspectorCard, { zone: legacyZone, onEdit() {}, onDelete() {} }),
  );
  assert.match(legacyCardHtml, /Obstacle/);
  assert.match(
    legacyCardHtml,
    /class="ms-route-head[^"]*"[\s\S]*?class="ms-route-actions[^"]*"[\s\S]*?aria-label="Edit Exclusion 1"/,
  );
  assert.match(legacyCardHtml, /aria-label="Edit Exclusion 1"[^>]*title="Edit zone"/);
  assert.match(legacyCardHtml, /aria-label="Delete Exclusion 1"[^>]*title="Delete zone"/);
  assert.doesNotMatch(legacyCardHtml, /More options|DotsThreeIcon/);
  assert.doesNotMatch(legacyCardHtml, /Attach to surface|Unresolved placement/);

  const placedZone = {
    ...legacyZone,
    placement: {
      version: 1,
      mode: "offset",
      minimumGapM: 2,
      source: SOURCE,
      anchors: [makeAnchor(0, 0, 0), makeAnchor(4, 0, 0), makeAnchor(4, 4, 0)],
      resolved: { key: "k", mesh: makeBoxMesh(0, 0, 2, 4, 4, 17), bottomZ: 2, topZ: 17 },
    },
  };
  const placedCardHtml = renderToStaticMarkup(
    React.createElement(AvoidInspectorCard, { zone: placedZone, onEdit() {}, onDelete() {} }),
  );
  assert.doesNotMatch(placedCardHtml, /Set base altitude|Attach to surface/);

  const unresolvedCardHtml = renderToStaticMarkup(
    React.createElement(AvoidInspectorCard, {
      zone: { ...placedZone, placement: { ...placedZone.placement, resolved: undefined } },
      onEdit() {},
      onDelete() {},
    }),
  );
  assert.doesNotMatch(unresolvedCardHtml, /Unresolved placement|Attach to surface/);
});

test("draft and edit floor altitude fields stay wired to their altitude controllers", () => {
  const inspector = fs.readFileSync("src/features/studio/studio-inspector-container.tsx", "utf8");
  assert.match(inspector, /floorAltitudeM:\s*drawing\.drawingAltM/);
  assert.match(
    inspector,
    /onFloorAltitudeChange:\s*\(meters\)\s*=>\s*drawing\.setDrawingAltM\(clampSnapRuler\(meters\)\)/,
  );
  assert.match(inspector, /"setDrawingAltM"/);

  const host = fs.readFileSync("src/features/studio/studio-shell-inspector-host.tsx", "utf8");
  assert.match(host, /setDrawingAltM:\s*drawing\.setDrawingAltM/);

  const designState = fs.readFileSync("src/features/design/use-design-panel-state.ts", "utf8");
  assert.match(designState, /floorAltitudeM:\s*editedAvoidRulerValue\(/);
  assert.match(designState, /onFloorAltitudeChange:\s*onEditedAvoidFloorChange/);
});

test("R17 #1: World GLB loading/error states block canCommit with actionable status and no legacy fallback", async () => {
  const { resolveEffectiveExclusionDraftStatus } = loadTsx(
    "src/features/studio/use-exclusion-placement-resolver.ts",
    "metric",
    {
      "@/shared/exclusion-surface-client-browser": { createBrowserExclusionSurfaceClient: () => null },
      react: {
        useCallback: (callback) => callback,
        useEffect() {},
        useMemo: (factory) => factory(),
        useRef: (current) => ({ current }),
        useState: (initial) => [typeof initial === "function" ? initial() : initial, () => {}],
      },
    },
  );

  const loadingState = resolveEffectiveExclusionDraftStatus({
    is3dWorldMission: true,
    isWorldActive: false,
    workerStatus: "loading",
    workerError: null,
    draftStatus: "idle",
    draftDiagnostic: null,
    commitReason: null,
    commitOk: true,
  });
  assert.equal(loadingState.status, "loading");
  assert.equal(loadingState.canCommit, false);
  assert.match(loadingState.statusMessage, /Loading World surface/);

  const errorState = resolveEffectiveExclusionDraftStatus({
    is3dWorldMission: true,
    isWorldActive: false,
    workerStatus: "error",
    workerError: "GLB decode failed.",
    draftStatus: "idle",
    draftDiagnostic: null,
    commitReason: null,
    commitOk: true,
  });
  assert.equal(errorState.status, "error");
  assert.equal(errorState.canCommit, false);
  assert.equal(errorState.statusMessage, "GLB decode failed.");

  const unavailableState = resolveEffectiveExclusionDraftStatus({
    is3dWorldMission: true,
    isWorldActive: false,
    workerStatus: "inactive",
    workerError: null,
    draftStatus: "idle",
    draftDiagnostic: null,
    commitReason: null,
    commitOk: true,
  });
  assert.equal(unavailableState.status, "error");
  assert.equal(unavailableState.canCommit, false);
  assert.match(unavailableState.statusMessage, /World surface unavailable/);

  const nonWorldState = resolveEffectiveExclusionDraftStatus({
    is3dWorldMission: false,
    isWorldActive: false,
    workerStatus: "inactive",
    workerError: null,
    draftStatus: "idle",
    draftDiagnostic: null,
    commitReason: null,
    commitOk: true,
  });
  assert.equal(nonWorldState.canCommit, true);

  const { useExclusionPlacementResolver } = loadTsx(
    "src/features/studio/use-exclusion-placement-resolver.ts",
    "metric",
    {
      "@/shared/exclusion-surface-client-browser": { createBrowserExclusionSurfaceClient: () => null },
      react: {
        useCallback: (callback) => callback,
        useEffect() {},
        useMemo: (factory) => factory(),
        useRef: (current) => ({ current }),
        useState: (initial) => [typeof initial === "function" ? initial() : initial, () => {}],
      },
    },
  );
  const resolver = useExclusionPlacementResolver({
    mission: { worldType: "3D", world: "Bridge" },
    sceneWorld: { blob: null, assetId: null, worldId: null, revisionId: null, transformKey: null },
  });
  const notReady = await resolver.resolvePlacement({ requestKey: "missing-client" });
  assert.equal(notReady.requestKey, "missing-client");
  assert.equal(notReady.diagnostic.code, "NOT_READY");
});

test("R17 #2: unresolved committed placed Exclusion zone never emits legacy prism or height handle", () => {
  const { addAreaAndAvoidEntities } = require("../src/features/scene/sync-area-entities.ts");
  const added = [];
  const primitives = [];
  const fakeColor = (value, alpha = 1) => ({
    value,
    alpha,
    red: 1,
    green: 0,
    blue: 0,
    withAlpha: (a) => fakeColor(value, a),
  });
  const FakeCesium = {
    ArcType: { NONE: "NONE" },
    Cartesian2: class {
      constructor(x, y) {
        this.x = x;
        this.y = y;
      }
    },
    Cartesian3: {
      fromDegrees: (lng, lat, height) => ({ lng, lat, height }),
      fromDegreesArray: (values) => values,
      fromDegreesArrayHeights: (values) => values,
    },
    Cartographic: { fromDegrees: (lng, lat) => ({ lng, lat }) },
    Color: Object.assign(
      {
        WHITE: fakeColor("#fff"),
        BLACK: fakeColor("#000"),
        TRANSPARENT: fakeColor("#000", 0),
        fromCssColorString: (v) => fakeColor(v),
      },
      { withAlpha: (a) => fakeColor("#000", a) },
    ),
    DistanceDisplayCondition: class {},
    LabelStyle: { FILL_AND_OUTLINE: "FILL_AND_OUTLINE" },
    PolygonHierarchy: class {
      constructor(p) {
        this.positions = p;
      }
    },
    PolylineDashMaterialProperty: class {
      constructor(opts) {
        this.opts = opts;
      }
    },
  };
  const viewer = {
    entities: {
      values: added,
      add: (entity) => {
        added.push(entity);
        return entity;
      },
      remove: () => false,
    },
    scene: {
      globe: { show: true, getHeight: () => 0 },
      primitives: {
        get length() {
          return primitives.length;
        },
        get: (i) => primitives[i],
        add: (p) => primitives.push(p),
        remove: (p) => {
          const idx = primitives.indexOf(p);
          if (idx >= 0) primitives.splice(idx, 1);
        },
      },
    },
  };
  const mission = {
    ...domain.emptyMission(),
    worldType: "3D",
    world: "Bridge",
    origin: { lat: 34.05, lng: -117.16 },
    areas: [],
    waypoints: [],
    avoids: [
      {
        id: "unresolved-placed",
        label: "Unresolved placed",
        zoneKind: "exclusion",
        shape: "polygon",
        points: [
          { x: 0, y: 0 },
          { x: 5, y: 0 },
          { x: 5, y: 5 },
        ],
        heightM: 12,
        baseAltM: 2,
        placement: {
          version: 1,
          mode: "surface",
          minimumGapM: 0,
          source: SOURCE,
          anchors: [makeAnchor(0, 0, 2), makeAnchor(5, 0, 2), makeAnchor(5, 5, 2)],
        },
      },
    ],
  };

  addAreaAndAvoidEntities({
    viewer,
    Cesium: FakeCesium,
    mission,
    origin: mission.origin,
    cssColor: (token, alpha) => fakeColor(token, alpha),
    selection: { kind: "avoid", id: "unresolved-placed" },
    showAreaSurface: false,
    worldModelActive: true,
    worldModelSurfaceKey: "world-key",
  });

  const ids = added.map((e) => e.id);
  assert.ok(ids.includes("ms-avoid-outline-unresolved-placed"), "renders dashed footprint outline only");
  assert.equal(ids.includes("ms-avoid-unresolved-placed"), false, "never emits legacy prism polygon");
  assert.equal(ids.includes("ms-avoid-cap-unresolved-placed"), false, "never emits legacy cap");
  assert.equal(ids.includes("ms-avoid-top-outline-unresolved-placed"), false, "never emits legacy top outline");
  assert.equal(ids.includes("ms-avoid-z-unresolved-placed"), false, "never emits scalar height-drag line");
  assert.equal(ids.includes("ms-avoid-height-unresolved-placed"), false, "never emits scalar height-drag handle");
  assert.equal(primitives.length, 0, "never creates volume primitive without resolved mesh");
});

test("resolved placed Exclusion draws center axis and height handle at exact ENU top", () => {
  const handles = loadTsx("src/features/scene/exclusion-avoid-handles.ts");
  const added = [];
  const fakeColor = { withAlpha: () => fakeColor };
  const FakeCesium = Cesium;
  const viewer = { entities: { add: (entity) => (added.push(entity), entity) } };
  const mesh = makeBoxMesh(0, 0, 2, 10, 10, 12);
  const avoid = {
    id: "placed",
    label: "Placed",
    zoneKind: "exclusion",
    shape: "polygon",
    heightM: 10,
    points: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
    ],
    placement: {
      version: 1,
      mode: "surface",
      minimumGapM: 0,
      source: SOURCE,
      anchors: [makeAnchor(0, 0, 2)],
      resolved: { key: "r1", mesh, bottomZ: 2, topZ: 12 },
    },
  };
  const offsetAvoid = {
    ...avoid,
    id: "offset",
    placement: { ...avoid.placement, mode: "offset", minimumGapM: 0 },
  };
  const inclusion = { ...avoid, id: "inclusion", zoneKind: "inclusion", placement: undefined };
  const noLanding = { ...avoid, id: "no-landing", zoneKind: "noLanding", placement: undefined };
  handles.syncAvoidHeightHandles({
    viewer,
    Cesium: FakeCesium,
    mission: {
      avoids: [
        avoid,
        offsetAvoid,
        inclusion,
        noLanding,
        { ...avoid, id: "unresolved", placement: { ...avoid.placement, resolved: undefined } },
      ],
    },
    origin: { lat: 34.05, lng: -117.16 },
    selection: null,
    cssColor: () => fakeColor,
    preferences: { unitSystem: "metric" },
    renderedHeight: () => -1,
  });
  const axis = added.find((entity) => entity.id === "ms-avoid-z-placed");
  const handle = added.find((entity) => entity.id === "ms-avoid-height-placed");
  assert.ok(axis && handle);
  const expectedTop = volumeMesh.surfaceEnuToCartesian(
    Cesium,
    { lat: 34.05, lng: -117.16 },
    {
      x: 10 / 3,
      y: 10 / 3,
      z: 12,
    },
  );
  for (const coordinate of ["x", "y", "z"])
    assert.equal(axis.polyline.positions[1][coordinate], expectedTop[coordinate]);
  assert.deepEqual(handle.position, axis.polyline.positions[1]);
  assert.equal(handle.label.text, "10.0 m");
  const baseHandle = added.find((entity) => entity.id === "ms-avoid-base-offset");
  assert.ok(baseHandle, "Offset placed Exclusion gets a bottom handle");
  const expectedBottom = volumeMesh.surfaceEnuToCartesian(
    Cesium,
    { lat: 34.05, lng: -117.16 },
    { x: 10 / 3, y: 10 / 3, z: 2 },
  );
  assert.equal(baseHandle.position.z, expectedBottom.z);
  assert.equal(baseHandle.label.text, "Base 2.0 m");
  assert.equal(baseHandle.label.pixelOffset.y, 18);
  assert.equal(
    added.some((entity) => entity.id === "ms-avoid-base-placed"),
    false,
    "Snap keeps top handle only",
  );
  assert.equal(
    added.some((entity) => entity.id === "ms-avoid-base-inclusion"),
    false,
  );
  assert.equal(
    added.some((entity) => entity.id === "ms-avoid-base-no-landing"),
    false,
  );
  assert.equal(
    added.some((entity) => entity.id === "ms-avoid-height-unresolved"),
    false,
  );
});

test("flat-top preview shifts upper vertices without mutating resolved mesh", () => {
  const handles = loadTsx("src/features/scene/exclusion-avoid-handles.ts");
  const mesh = makeBoxMesh(0, 0, 2, 4, 4, 12);
  const before = structuredClone(mesh);
  const preview = handles.adjustMeshFlatTopForPreview(mesh, 12, 15);
  assert.deepEqual(mesh, before);
  assert.deepEqual(
    preview.vertices.slice(0, 4).map((vertex) => vertex.z),
    [2, 2, 2, 2],
  );
  assert.deepEqual(
    preview.vertices.slice(4).map((vertex) => vertex.z),
    [15, 15, 15, 15],
  );
});

test("Offset base preview moves only the bottom, clamps at one metre, updates both labels, and restores", () => {
  const primitiveCalls = [];
  const handles = loadTsx("src/features/scene/exclusion-avoid-handles.ts", "metric", {
    "./exclusion-volume-mesh": {
      ensureExclusionVolumePrimitive: (options) => primitiveCalls.push(options),
      surfaceEnuToCartesian: (_, __, point) => ({ ...point }),
    },
  });
  const mesh = makeBoxMesh(0, 0, 2, 4, 4, 12);
  const avoid = {
    id: "base-preview",
    label: "Base Preview",
    zoneKind: "exclusion",
    shape: "polygon",
    points: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 0, y: 4 },
    ],
    heightM: 10,
    baseAltM: 2,
    placement: {
      version: 1,
      mode: "offset",
      minimumGapM: 0,
      source: SOURCE,
      anchors: [],
      resolved: { key: "r1", mesh, bottomZ: 2, topZ: 12 },
    },
  };
  const value = (initial) => ({
    value: initial,
    setValue(next) {
      this.value = next;
    },
  });
  const axis = { polyline: { positions: value([]) } };
  const height = { position: value(null), label: { text: value("10.0 m") } };
  const base = { position: value(null), label: { text: value("Base 2.0 m") } };
  const viewer = {
    entities: {
      getById: (id) =>
        ({
          "ms-avoid-z-base-preview": axis,
          "ms-avoid-height-base-preview": height,
          "ms-avoid-base-base-preview": base,
        })[id],
    },
    scene: { requestRender() {} },
  };
  const args = {
    viewer,
    Cesium,
    origin: { lat: 34.05, lng: -117.16 },
    avoid,
    color: Cesium.Color.RED,
    outlineColor: Cesium.Color.RED,
    unitSystem: "metric",
  };
  handles.previewPlacedAvoidBase({ ...args, bottomZ: 6 });
  assert.deepEqual(
    primitiveCalls
      .at(-1)
      .mesh.vertices.slice(0, 4)
      .map((vertex) => vertex.z),
    [6, 6, 6, 6],
  );
  assert.deepEqual(
    primitiveCalls
      .at(-1)
      .mesh.vertices.slice(4)
      .map((vertex) => vertex.z),
    [12, 12, 12, 12],
  );
  assert.equal(mesh.vertices[0].z, 2, "preview keeps resolved mesh immutable");
  assert.equal(base.position.value.z, 6);
  assert.equal(base.label.text.value, "Base 6.0 m");
  assert.equal(height.position.value.z, 12);
  assert.equal(height.label.text.value, "6.0 m");
  handles.previewPlacedAvoidBase({ ...args, bottomZ: 20 });
  assert.equal(primitiveCalls.at(-1).mesh.vertices[0].z, 11, "base cannot cross top minus one metre");
  assert.equal(height.label.text.value, "1.0 m");
  handles.previewPlacedAvoidBase({ ...args, bottomZ: 0 });
  assert.equal(primitiveCalls.at(-1).mesh.vertices[0].z, 0, "downward drag follows the preview cursor");
  handles.restorePlacedAvoidHeight({ ...args, heightM: undefined });
  assert.equal(primitiveCalls.at(-1).mesh, mesh);
  assert.equal(base.position.value.z, 2);
  assert.equal(base.label.text.value, "Base 2.0 m");
  assert.equal(height.label.text.value, "10.0 m");
});

test("base-handle drag previews, clamps, cancels cleanly, awaits commit, and restores on refusal", async () => {
  const previews = [];
  const restores = [];
  const { createAvoidHeightDrag } = loadTsx("src/features/scene/scene-avoid-height-drag.ts", "metric", {
    "./exclusion-avoid-handles": {
      previewPlacedAvoidBase: (args) => previews.push(args.bottomZ),
      previewPlacedAvoidHeight() {},
      restorePlacedAvoidHeight: () => restores.push(true),
    },
    "@/shared/mission-design-preferences": { readMissionDesignPreferences: () => ({ unitSystem: "metric" }) },
  });
  const mesh = makeBoxMesh(0, 0, 2, 4, 4, 12);
  const zone = {
    id: "drag-base",
    zoneKind: "exclusion",
    shape: "polygon",
    points: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 0, y: 4 },
    ],
    heightM: 10,
    placement: {
      mode: "offset",
      minimumGapM: 0,
      source: SOURCE,
      anchors: [],
      resolved: { key: "r1", mesh, bottomZ: 2, topZ: 12 },
    },
  };
  const mission = { ...domain.emptyMission(), avoids: [zone] };
  const position = { x: 2, y: 2, z: 2 };
  const callbacks = [];
  let resolveCommit;
  let commitSignal;
  const dragState = {
    avoidId: null,
    avoidHandleKind: "height",
    avoidPosition: null,
    avoidStartY: 0,
    avoidStartHeight: 0,
    avoidPreviewHeight: 0,
    avoidBaseWorldHeight: null,
    dragged: false,
    cameraInputs: true,
  };
  const viewer = {
    clock: { currentTime: 0 },
    canvas: { clientHeight: 100 },
    camera: { positionCartographic: { height: 100 } },
    entities: {
      getById: (id) => (id === "ms-avoid-base-drag-base" ? { position: { getValue: () => position } } : undefined),
    },
    scene: { screenSpaceCameraController: { enableInputs: true }, requestRender() {} },
  };
  const drag = createAvoidHeightDrag({
    viewer,
    Cesium,
    dragState,
    missionRef: { current: mission },
    pickRef: {
      current: {
        onAvoidHeightChange() {},
        onAvoidBaseChange: (id, value, options) => {
          callbacks.push([id, value]);
          commitSignal = options.signal;
          return new Promise((resolve) => {
            resolveCommit = resolve;
          });
        },
      },
    },
    canvasPosition: (point) => point,
  });
  const picked = [{ id: { id: "ms-avoid-base-drag-base" } }];
  assert.equal(drag.begin({ x: 0, y: 100 }, picked), true);
  drag.preview({ x: 0, y: 90 });
  assert.equal(previews[0], 11, "drag clamps to topZ - 1");
  drag.cancel();
  assert.equal(restores.length, 1);
  assert.equal(viewer.scene.screenSpaceCameraController.enableInputs, true);
  assert.equal(drag.begin({ x: 0, y: 100 }, picked), true);
  drag.preview({ x: 0, y: 110 });
  assert.equal(previews[1], -8, "downward drag lowers the base");
  const commit = drag.commit();
  assert.deepEqual(callbacks, [["drag-base", -8]]);
  assert.equal(commitSignal.aborted, false);
  assert.equal(restores.length, 1, "the preview stays visible while the async mission update is pending");
  resolveCommit(false);
  await commit;
  assert.equal(restores.length, 2, "a refused commit restores the original placed geometry");
});

test("Snap and Offset height previews keep uniform flat tops while dragging", () => {
  const primitiveCalls = [];
  const handles = loadTsx("src/features/scene/exclusion-avoid-handles.ts", "metric", {
    "./exclusion-volume-mesh": {
      ensureExclusionVolumePrimitive: (options) => primitiveCalls.push(options),
      surfaceEnuToCartesian: (_, __, point) => ({ ...point }),
    },
  });
  const makePairedMesh = (lows, tops) => ({
    frame: "MISSION_ENU_METERS",
    indices: [],
    vertices: [...lows.map((z, i) => ({ x: i, y: 0, z })), ...tops.map((z, i) => ({ x: i, y: 0, z }))],
  });
  const makeViewer = () => {
    const axis = {
      polyline: {
        positions: {
          setValue(value) {
            this.value = value;
          },
        },
      },
    };
    const handle = {
      position: {
        setValue(value) {
          this.value = value;
        },
      },
      label: {
        text: {
          setValue(value) {
            this.value = value;
          },
        },
      },
    };
    return {
      axis,
      handle,
      viewer: {
        entities: {
          getById: (id) =>
            id.startsWith("ms-avoid-z-") ? axis : id.startsWith("ms-avoid-height-") ? handle : undefined,
        },
        scene: { requestRender() {} },
      },
    };
  };
  const preview = (mesh, topZ, heightM, mode = "surface") => {
    const { axis, handle, viewer } = makeViewer();
    const avoid = {
      id: "snap-preview",
      label: "Snap preview",
      zoneKind: "exclusion",
      shape: "polygon",
      heightM: 10,
      points: [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 0, y: 2 },
      ],
      placement: {
        version: 1,
        mode,
        minimumGapM: 0,
        source: SOURCE,
        anchors: [makeAnchor(0, 0, 0)],
        resolved: {
          key: "snap",
          mesh,
          bottomZ: Math.min(...mesh.vertices.slice(0, mesh.vertices.length / 2).map((v) => v.z)),
          topZ,
        },
      },
    };
    handles.previewPlacedAvoidHeight({
      viewer,
      Cesium,
      origin: { lat: 0, lng: 0 },
      avoid,
      heightM,
      color: Cesium.Color.RED,
      outlineColor: Cesium.Color.RED,
      unitSystem: "metric",
    });
    return {
      mesh: primitiveCalls.at(-1).mesh,
      handleZ: handle.position.value.z,
      axisTopZ: axis.polyline.positions.value[1].z,
    };
  };

  const fullRoof = makePairedMesh([0, 2, 2, 0], [4.5, 4.5, 4.5, 4.5]);
  const fullRaised = preview(fullRoof, 4.5, 14);
  assert.deepEqual(
    fullRaised.mesh.vertices.slice(4).map((vertex) => vertex.z),
    [8.5, 8.5, 8.5, 8.5],
  );
  assert.equal(fullRaised.handleZ, 8.5);
  assert.equal(fullRaised.axisTopZ, 8.5);
  const fullLowered = preview(fullRoof, 4.5, 1);
  assert.deepEqual(
    fullLowered.mesh.vertices.slice(4).map((vertex) => vertex.z),
    [0.05, 2.05, 2.05, 0.05],
  );
  assert.equal(fullLowered.handleZ, 2.05);
  assert.equal(fullLowered.axisTopZ, 2.05);

  const mixed = makePairedMesh([0, 2, 2, 0], [4, 4, 12, 12]);
  const mixedRaised = preview(mixed, 12, 16);
  assert.deepEqual(
    mixedRaised.mesh.vertices.slice(4).map((vertex) => vertex.z),
    [18, 18, 18, 18],
  );
  assert.equal(mixedRaised.handleZ, 18);
  const mixedLowered = preview(mixed, 12, 1);
  assert.deepEqual(
    mixedLowered.mesh.vertices.slice(4).map((vertex) => vertex.z),
    [3, 3, 3, 3],
  );
  assert.equal(mixedLowered.handleZ, 3);
  assert.equal(mixedLowered.axisTopZ, 3);

  const offsetRaised = preview(makeBoxMesh(0, 0, 2, 4, 4, 12), 12, 14, "offset");
  assert.deepEqual(
    offsetRaised.mesh.vertices.slice(4).map((vertex) => vertex.z),
    [16, 16, 16, 16],
  );
  assert.equal(offsetRaised.handleZ, 16);
  const offsetLowered = preview(makeBoxMesh(0, 0, 2, 4, 4, 12), 12, 1, "offset");
  assert.deepEqual(
    offsetLowered.mesh.vertices.slice(4).map((vertex) => vertex.z),
    [3, 3, 3, 3],
  );
  assert.equal(offsetLowered.handleZ, 3);
});

test("placed height commit re-resolves once and rejects collision or stale World", async () => {
  const { commitPlacedAvoidHeight } = loadTsx("src/features/studio/use-placed-avoid-height.ts");
  const points = [
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 0, y: 4 },
  ];
  const anchors = [makeAnchor(0, 0, 2), makeAnchor(4, 0, 2), makeAnchor(0, 4, 2)];
  const mesh = makeBoxMesh(0, 0, 2, 4, 4, 12);
  const placementBase = { version: 1, mode: "surface", minimumGapM: 0, source: SOURCE, anchors };
  const zone = {
    id: "height-zone",
    label: "Height zone",
    zoneKind: "exclusion",
    shape: "polygon",
    points,
    heightM: 10,
    placement: { ...placementBase, resolved: { key: "", mesh, bottomZ: 2, topZ: 12 } },
  };
  zone.placement.resolved.key = domain.placementInputKey(zone, zone.placement);
  const mission = { ...domain.emptyMission(), avoids: [zone] };
  const calls = [];
  const commits = [];
  const announcements = [];
  const resolver = {
    isWorldActive: true,
    workerStatus: "ready",
    worldIdentity: SOURCE,
    resolvePlacement: async (request) => (
      calls.push(request),
      { ok: true, source: SOURCE, mesh: makeBoxMesh(0, 0, 2, 4, 4, 15), bottomZ: 2, topZ: 15 }
    ),
  };
  const commands = { updateMissionFromPanel: (...args) => commits.push(args) };
  const ui = { say: (message) => announcements.push(message), setSelection: (selection) => (ui.selection = selection) };
  const ok = await commitPlacedAvoidHeight({ mission, resolver, commands, ui, id: zone.id, heightM: 13.04 });
  assert.equal(ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].heightM, 13);
  assert.equal(commits.length, 1);
  assert.equal(commits[0][0].avoids[0].heightM, 13);
  assert.equal(
    domain.validateExclusionPlacementRecord(commits[0][0].avoids[0].placement, commits[0][0].avoids[0]).ok,
    true,
  );
  assert.deepEqual(ui.selection, { kind: "avoid", id: zone.id });

  const collisionResolver = {
    ...resolver,
    resolvePlacement: async () => ({
      ok: false,
      diagnostic: { code: "OTHER_LAYER_COLLISION", message: "Other layer collision." },
    }),
  };
  const refused = await commitPlacedAvoidHeight({
    mission,
    resolver: collisionResolver,
    commands,
    ui,
    id: zone.id,
    heightM: 14,
  });
  assert.equal(refused, false);
  assert.equal(commits.length, 1);
  assert.equal(mission.avoids[0].heightM, 10);
  const staleResolver = { ...resolver, isWorldActive: false };
  assert.equal(
    await commitPlacedAvoidHeight({ mission, resolver: staleResolver, commands, ui, id: zone.id, heightM: 14 }),
    false,
  );
  assert.equal(commits.length, 1);
  assert.equal(announcements.length, 2);

  let finishLateHeight;
  const lateController = new AbortController();
  const lateCommits = [];
  const lateSelections = [];
  const lateHeight = commitPlacedAvoidHeight({
    mission,
    resolver: {
      ...resolver,
      resolvePlacement: () =>
        new Promise((resolve) => {
          finishLateHeight = resolve;
        }),
    },
    commands: { updateMissionFromPanel: (...args) => lateCommits.push(args) },
    ui: { say() {}, setSelection: (selection) => lateSelections.push(selection) },
    id: zone.id,
    heightM: 16,
    isCurrent: () => !lateController.signal.aborted,
  });
  lateController.abort();
  finishLateHeight({ ok: true, source: SOURCE, mesh: makeBoxMesh(0, 0, 2, 4, 4, 18), bottomZ: 2, topZ: 18 });
  assert.equal(await lateHeight, false, "late resolver success after abort is not committed");
  assert.equal(lateCommits.length, 0);
  assert.equal(lateSelections.length, 0);
});

test("Offset base commit rounds the base, height, and anchor elevations in one validated update", async () => {
  const { commitPlacedAvoidBase } = loadTsx("src/features/studio/use-placed-avoid-height.ts");
  const points = [
    { x: 100, y: 100 },
    { x: 104, y: 100 },
    { x: 100, y: 104 },
  ];
  const anchors = points.map((point) => makeAnchor(point.x, point.y, 2));
  const zone = {
    id: "base-commit",
    label: "Base Commit",
    zoneKind: "exclusion",
    shape: "polygon",
    points,
    heightM: 10,
    baseAltM: 2,
    placement: {
      version: 1,
      mode: "offset",
      minimumGapM: 0,
      source: SOURCE,
      anchors,
      resolved: { key: "", mesh: makeBoxMesh(100, 100, 2, 104, 104, 12), bottomZ: 2, topZ: 12 },
    },
  };
  zone.placement.resolved.key = domain.placementInputKey(zone, zone.placement);
  const mission = { ...domain.emptyMission(), avoids: [zone] };
  const calls = [];
  const commits = [];
  const resolver = {
    isWorldActive: true,
    workerStatus: "ready",
    worldIdentity: SOURCE,
    resolvePlacement: async (request) => (
      calls.push(request),
      { ok: true, source: SOURCE, mesh: makeBoxMesh(100, 100, 4, 104, 104, 12), bottomZ: 4, topZ: 12 }
    ),
  };
  const ui = { say() {}, setSelection() {} };
  const ok = await commitPlacedAvoidBase({
    mission,
    resolver,
    commands: { updateMissionFromPanel: (...args) => commits.push(args) },
    ui,
    id: zone.id,
    bottomZ: 4.04,
  });
  assert.equal(ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].mode, "offset");
  assert.equal(calls[0].minimumGapM, 0);
  assert.equal(calls[0].heightM, 8);
  assert.deepEqual(
    calls[0].anchors.map((anchor) => anchor.position.z),
    [4, 4, 4],
  );
  assert.equal(commits.length, 1);
  assert.equal(commits[0][0].avoids[0].baseAltM, 4);
  assert.equal(commits[0][0].avoids[0].heightM, 8);
  assert.equal(
    domain.validateExclusionPlacementRecord(commits[0][0].avoids[0].placement, commits[0][0].avoids[0]).ok,
    true,
  );

  let finishLateBase;
  const lateController = new AbortController();
  const lateCommits = [];
  const lateSelections = [];
  const lateBase = commitPlacedAvoidBase({
    mission,
    resolver: {
      ...resolver,
      resolvePlacement: () =>
        new Promise((resolve) => {
          finishLateBase = resolve;
        }),
    },
    commands: { updateMissionFromPanel: (...args) => lateCommits.push(args) },
    ui: { say() {}, setSelection: (selection) => lateSelections.push(selection) },
    id: zone.id,
    bottomZ: 5,
    isCurrent: () => !lateController.signal.aborted,
  });
  lateController.abort();
  finishLateBase({ ok: true, source: SOURCE, mesh: makeBoxMesh(100, 100, 5, 104, 104, 12), bottomZ: 5, topZ: 12 });
  assert.equal(await lateBase, false, "late resolver success after abort is not committed");
  assert.equal(lateCommits.length, 0);
  assert.equal(lateSelections.length, 0);
});

test("height and base commits refuse candidates that create a Take-off conflict", async () => {
  const { commitPlacedAvoidHeight, commitPlacedAvoidBase } = loadTsx("src/features/studio/use-placed-avoid-height.ts");
  const points = [
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 0, y: 4 },
  ];
  const anchors = points.map((point) => makeAnchor(point.x, point.y, 2));
  const zone = {
    id: "takeoff-commit",
    label: "Take-off Commit",
    zoneKind: "exclusion",
    shape: "polygon",
    points,
    heightM: 5,
    baseAltM: 2,
    placement: {
      version: 1,
      mode: "offset",
      minimumGapM: 0,
      source: SOURCE,
      anchors,
      resolved: { key: "", mesh: makeBoxMesh(0, 0, 2, 4, 4, 7), bottomZ: 2, topZ: 7 },
    },
  };
  zone.placement.resolved.key = domain.placementInputKey(zone, zone.placement);
  const mission = { ...domain.emptyMission(), spawn: { x: 2, y: 2 }, takeoffAltM: 12, avoids: [zone] };
  const commits = [];
  const messages = [];
  const resolver = {
    isWorldActive: true,
    workerStatus: "ready",
    worldIdentity: SOURCE,
    resolvePlacement: async (request) => ({
      ok: true,
      source: SOURCE,
      mesh: makeBoxMesh(0, 0, request.anchors[0].position.z, 4, 4, request.heightM + request.anchors[0].position.z),
      bottomZ: request.anchors[0].position.z,
      topZ: request.heightM + request.anchors[0].position.z,
    }),
  };
  const commands = { updateMissionFromPanel: (...args) => commits.push(args) };
  const ui = { say: (message) => messages.push(message), setSelection() {} };
  assert.equal(await commitPlacedAvoidHeight({ mission, resolver, commands, ui, id: zone.id, heightM: 20 }), false);
  assert.equal(await commitPlacedAvoidBase({ mission, resolver, commands, ui, id: zone.id, bottomZ: 0 }), false);
  assert.equal(commits.length, 0);
  assert.equal(messages.length, 2);
  assert.match(messages[0], /block a drone Take-off/);
  assert.equal(mission.avoids[0].baseAltM, 2);
  assert.equal(mission.avoids[0].heightM, 5);
});

test("R17 #3: draftExclusionMeshKey changes when resolved.key changes with identical bounds and counts", () => {
  const meshA = makeBoxMesh(0, 0, 2, 4, 4, 12);
  const meshB = makeBoxMesh(0, 0, 2, 4, 4, 12);
  const keyA = volumeMesh.draftExclusionMeshKey({ key: "recipe-v1", mesh: meshA, bottomZ: 2, topZ: 12 }, "surface-1");
  const keyB = volumeMesh.draftExclusionMeshKey({ key: "recipe-v2", mesh: meshB, bottomZ: 2, topZ: 12 }, "surface-1");
  assert.notEqual(keyA, keyB);
  assert.match(keyA, /recipe-v1/);
  assert.match(keyB, /recipe-v2/);
});

test("R17 #5: Edit async resolution preserves concurrent edits, clears stale resolved mesh, and rejects stale identity", () => {
  const { applyResolvedAvoidPlacement, clearAvoidPlacementResolved } = loadTsx(
    "src/features/design/use-design-panel-state.ts",
  );
  const meshOld = makeBoxMesh(0, 0, 0, 4, 4, 10);
  const meshNew = makeBoxMesh(0, 0, 2, 4, 4, 14);
  const anchors = [makeAnchor(0, 0, 0), makeAnchor(4, 0, 0), makeAnchor(4, 4, 0)];
  const initialZone = {
    id: "edit-z",
    label: "Before edit",
    zoneKind: "exclusion",
    shape: "polygon",
    points: anchors.map((a) => ({ x: a.position.x, y: a.position.y })),
    type: "obstacle",
    heightM: 10,
    clearanceM: 2,
    baseAltM: 0,
    placement: {
      version: 1,
      mode: "surface",
      minimumGapM: 2,
      source: SOURCE,
      anchors,
      resolved: { key: "old-key", mesh: meshOld, bottomZ: 0, topZ: 10 },
    },
  };

  // (c) Clearing resolved mesh during re-solve drops stale geometry while keeping recipe
  const cleared = clearAvoidPlacementResolved(initialZone);
  assert.equal(cleared.placement.resolved, undefined);
  assert.equal(cleared.placement.mode, "surface");
  assert.deepEqual(cleared.placement.anchors, anchors);

  // (a) Concurrent edits to type/clearanceM/label made while solving survive merge
  const concurrentDraft = { ...cleared, type: "privacy", clearanceM: 5, label: "Renamed while solving" };
  const mergedOk = applyResolvedAvoidPlacement(
    concurrentDraft,
    SOURCE,
    "offset",
    3,
    12,
    { ok: true, source: SOURCE, mesh: meshNew, bottomZ: 2, topZ: 14 },
    "new-key",
  );
  assert.equal(mergedOk.ok, true);
  assert.equal(mergedOk.zone.type, "privacy");
  assert.equal(mergedOk.zone.clearanceM, 5);
  assert.equal(mergedOk.zone.label, "Renamed while solving");
  assert.equal(mergedOk.zone.heightM, 12);
  assert.equal(mergedOk.zone.baseAltM, 2);
  assert.equal(mergedOk.zone.placement.mode, "offset");
  assert.equal(mergedOk.zone.placement.minimumGapM, 3);
  assert.equal(mergedOk.zone.placement.resolved.key, "new-key");

  // (b) Post-solve source mismatch is rejected as stale and clears resolved geometry
  const mergedStale = applyResolvedAvoidPlacement(
    initialZone,
    SOURCE,
    "offset",
    2,
    12,
    { ok: true, source: OTHER_SOURCE, mesh: meshNew, bottomZ: 2, topZ: 14 },
    "new-key",
  );
  assert.equal(mergedStale.ok, false);
  assert.equal(mergedStale.status, "stale");
  assert.equal(mergedStale.zone.placement.resolved, undefined);
});

test("R30: Offset edit ruler starts at resolved floor, updates anchors and base, and keeps height on re-resolve", () => {
  const editRuler = require("../src/features/design/exclusion-edit-ruler.ts");
  const { applyResolvedAvoidPlacement, beginEditedAvoidResolve } = editRuler;
  const mesh = makeBoxMesh(0, 0, 4, 4, 4, 14);
  const anchors = [makeAnchor(0, 0, 4), makeAnchor(4, 0, 4), makeAnchor(4, 4, 4)];
  const zone = {
    id: "edit-ruler-zone",
    label: "Offset edit",
    zoneKind: "exclusion",
    shape: "polygon",
    points: anchors.map(({ position }) => ({ x: position.x, y: position.y })),
    heightM: 10,
    baseAltM: 4,
    placement: {
      version: 1,
      mode: "offset",
      minimumGapM: 2,
      source: SOURCE,
      anchors,
      resolved: { key: "old", mesh, bottomZ: 4, topZ: 14 },
    },
  };
  assert.equal(editRuler.editedAvoidRulerValue(zone), 4, "resolved bottom initializes the ruler");
  const next = editRuler.withEditedAvoidFloor(zone, 8.25);
  assert.equal(next.baseAltM, 8.3, "ruler value keeps tenth-metre precision");
  assert.equal(next.heightM, 10);
  assert.ok(next.placement.anchors.every(({ position }) => position.z === 8.3));
  assert.deepEqual(next.points, zone.points);
  const resolving = beginEditedAvoidResolve(next, "offset", 2, next.heightM);
  assert.equal(resolving.resolved.bottomZ, 4, "same-mode mesh remains visible while resolving");
  assert.equal(
    editRuler.editedAvoidRulerValue(resolving.zone, true),
    8.3,
    "ruler follows the requested floor while mesh resolves",
  );
  const merged = applyResolvedAvoidPlacement(
    resolving.zone,
    SOURCE,
    "offset",
    2,
    next.heightM,
    { ok: true, source: SOURCE, mesh: makeBoxMesh(0, 0, 8.3, 4, 4, 18.3), bottomZ: 8.3, topZ: 18.3 },
    "new-floor-key",
  );
  assert.equal(merged.ok, true);
  assert.equal(merged.zone.baseAltM, 8.3);
  assert.equal(merged.zone.placement.resolved.bottomZ, 8.3);
  assert.equal(merged.zone.placement.resolved.topZ, 18.3);
  assert.equal(merged.zone.heightM, 10);

  const panelState = fs.readFileSync("src/features/design/use-design-panel-state.ts", "utf8");
  const viewport = fs.readFileSync("src/features/studio/studio-scene-viewport.tsx", "utf8");
  assert.match(panelState, /missionProps\.worldType === "3D"[\s\S]*editPlacement\?\.mode === "offset"/);
  assert.match(panelState, /onEditedAvoidRulerChange\?\.\(null\)/);
  assert.match(
    viewport,
    /editedExclusionRuler !== null[\s\S]*DrawingAltitudeRuler[\s\S]*editedExclusionRuler\?\.onChange/,
  );
  assert.match(
    fs.readFileSync("src/features/scene/scene-draft-sync.ts", "utf8"),
    /floorPreview\?\.points[\s\S]*floorPreview\?\.altitudeM/,
  );
});

test("R33: Edit surface attach re-queries every corner and keeps snapped anchors and negative floor", async () => {
  const editRuler = require("../src/features/design/exclusion-edit-ruler.ts");
  const points = [
    { x: 1, y: 2 },
    { x: 3, y: 4 },
    { x: 5, y: 6 },
  ];
  const calls = [];
  const snapped = await editRuler.queryEditedAvoidSurfaceAnchors(points, async (ray) => {
    calls.push(ray);
    const i = calls.length - 1;
    return {
      ok: true,
      hit: {
        frame: "MISSION_ENU_METERS",
        identity: SOURCE,
        primitiveId: `terrain-${i}`,
        triangleIndex: i,
        position: { x: points[i].x + 0.0000001, y: points[i].y - 0.0000001, z: -10.6 },
        normal: { x: 0, y: 0, z: 1 },
        barycentric: [1, 0, 0],
        distanceM: 5010.6,
        side: "front",
      },
    };
  });
  assert.equal(calls.length, points.length);
  assert.deepEqual(
    calls.map(({ origin, direction }) => ({ origin, direction })),
    points.map((point) => ({
      origin: { x: point.x, y: point.y, z: 5000 },
      direction: { x: 0, y: 0, z: -1 },
    })),
  );
  assert.ok(snapped.every((anchor) => anchor.position.z === -10.6));
  assert.deepEqual(
    snapped.map(({ position }) => ({ x: position.x, y: position.y })),
    points,
  );
  assert.ok(snapped.every((anchor) => anchor.primitiveId.startsWith("terrain-")));
  let missIndex = 0;
  const missed = await editRuler.queryEditedAvoidSurfaceAnchors(points, async () => {
    const index = missIndex++;
    return index === 1 ? { ok: true, hit: null } : { ok: true, hit: { position: { z: -10.6 } } };
  });
  assert.equal(missed, null);

  let cylinderCalls = 0;
  const cylinderAnchors = await editRuler.queryEditedAvoidSurfaceAnchors(
    points,
    async () => {
      cylinderCalls++;
      if (cylinderCalls === 2) return { ok: true, hit: null };
      return {
        ok: true,
        hit: {
          frame: "MISSION_ENU_METERS",
          identity: SOURCE,
          primitiveId: "terrain-cylinder",
          triangleIndex: 0,
          position: { x: 99, y: 99, z: cylinderCalls === 4 ? -12 : -10 },
          normal: { x: 0, y: 0, z: 1 },
          barycentric: [1, 0, 0],
          distanceM: 5010,
          side: "front",
        },
      };
    },
    "cylinder",
  );
  assert.equal(cylinderCalls, points.length + 1, "a perimeter miss triggers a center seed query");
  assert.equal(cylinderAnchors.length, points.length);
  assert.deepEqual(
    cylinderAnchors.map(({ position }) => ({ x: position.x, y: position.y })),
    points,
  );
  assert.equal(cylinderAnchors[1].position.z, -12, "the center hit fills a missed perimeter vertex");

  const flatAnchors = points.map((point) => makeAnchor(point.x, point.y, 10));
  const offsetZone = {
    id: "r33-offset-zone",
    label: "Offset",
    zoneKind: "exclusion",
    shape: "polygon",
    points,
    heightM: 8,
    baseAltM: 10,
    placement: { version: 1, mode: "offset", minimumGapM: 2, source: SOURCE, anchors: flatAnchors },
  };
  const negative = editRuler.withEditedAvoidFloor(offsetZone, -23.1);
  assert.equal(editRuler.editedAvoidRulerValue(negative), -23.1);
  assert.equal(negative.baseAltM, -23.1);
  const merged = editRuler.applyResolvedAvoidPlacement(
    negative,
    SOURCE,
    "surface",
    2,
    8,
    { ok: true, source: SOURCE, mesh: makeBoxMesh(0, 0, -10.6, 6, 6, -2.6), bottomZ: -10.6, topZ: -2.6 },
    "surface-key",
    snapped,
  );
  assert.equal(merged.zone.baseAltM, -10.6);
  assert.deepEqual(merged.zone.placement.anchors, snapped);
  let sentRequest;
  let resolvedDraft;
  await editRuler.resolveEditedAvoidRequest({
    zone: offsetZone,
    mode: "surface",
    minimumGapM: 2,
    heightM: 8,
    expectedSeq: 4,
    getSeq: () => 4,
    getLatest: () => offsetZone,
    queryRay: async () => ({ ok: true, hit: snapped[0] }),
    resolvePlacement: async (request) => {
      sentRequest = request;
      return {
        ok: true,
        requestKey: request.requestKey,
        source: SOURCE,
        mesh: makeBoxMesh(0, 0, -10.6, 6, 6, -2.6),
        bottomZ: -10.6,
        topZ: -2.6,
      };
    },
    onFail: () => assert.fail("surface attach should resolve"),
    onResolved: (merged) => {
      resolvedDraft = merged;
    },
  });
  assert.deepEqual(
    sentRequest.anchors.map(({ position }) => ({ x: position.x, y: position.y })),
    points,
  );
  assert.deepEqual(resolvedDraft.zone.placement.anchors, sentRequest.anchors);

  let syncedDraft;
  let syncedPlacement;
  const committedNegative = { ...offsetZone, baseAltM: -23.1, heightM: 11 };
  const lastPreviewed = { current: offsetZone };
  editRuler.syncExternalAvoidById(
    [committedNegative],
    committedNegative.id,
    lastPreviewed,
    (zone) => {
      syncedDraft = zone;
    },
    (state) => {
      syncedPlacement = state;
    },
  );
  assert.equal(lastPreviewed.current, committedNegative);
  assert.equal(syncedDraft.baseAltM, -23.1);
  assert.equal(editRuler.editedAvoidRulerValue(syncedDraft), -23.1);
  assert.equal(syncedPlacement.mode, "offset");

  const panelState = fs.readFileSync("src/features/design/use-design-panel-state.ts", "utf8");
  const editRulerSource = fs.readFileSync("src/features/design/exclusion-edit-ruler.ts", "utf8");
  assert.match(panelState, /lastPreviewedAvoidRef\.current = next/);
  assert.match(panelState, /syncExternalAvoidById\(\s*mission\.avoids,\s*editingAvoidId/);
  assert.match(panelState, /resolveEditedAvoidRequest\(/);
  assert.match(editRulerSource, /queryEditedAvoidSurfaceAnchors\(zone\.points/);
  assert.match(editRulerSource, /if \(!snapped\) return input\.onFail\(\)/);
});

test("R17 #6: Exclusion draft hides legacy draped wall/cap when resolved is null and aligns ms-pending-check with marker #0", () => {
  const { syncDraftOverlay } = require("../src/features/scene/scene-draft-sync.ts");
  const entities = [];
  const viewer = {
    entities: {
      values: entities,
      getById: (id) => entities.find((e) => e.id === id),
      add: (options) => {
        const entity = new Cesium.Entity({ id: options.id });
        entities.push(entity);
        return entity;
      },
      remove: (entity) => {
        const idx = entities.indexOf(entity);
        if (idx === -1) return false;
        entities.splice(idx, 1);
        return true;
      },
    },
    scene: {
      sampleHeightSupported: false,
      globe: { show: true, getHeight: () => 0 },
      primitives: { length: 0, get: () => undefined, remove: () => undefined },
    },
  };
  const mission = {
    ...domain.emptyMission(),
    worldType: "3D",
    world: "Bridge",
    origin: { lat: 34.0511, lng: -117.1645 },
  };
  const draftPoints = [
    { x: 0, y: 0, z: 18.5 },
    { x: 8, y: 0, z: 19.2 },
    { x: 8, y: 8, z: 17.8 },
  ];

  const priorDocument = global.document;
  global.document = {
    createElement: () => ({ getContext: () => null, toDataURL: () => "data:image/png;base64,test" }),
  };
  try {
    syncDraftOverlay(
      viewer,
      Cesium,
      mission,
      draftPoints,
      "avoid",
      "polygon",
      { x: 0.2, y: 0.2 },
      true,
      { lineSpacingM: 8, orientationDeg: 0, paddingM: 0 },
      { type: "obstacle", heightM: 15, clearanceM: 2 },
      2,
      false,
      true,
      "surface-key",
      null,
    );
  } finally {
    if (priorDocument === undefined) delete global.document;
    else global.document = priorDocument;
  }

  assert.equal(viewer.entities.getById("ms-pending-zone-fill"), undefined, "no legacy draped wall/fill when null");
  assert.equal(viewer.entities.getById("ms-pending-zone-cap"), undefined, "no legacy cap when null");
  assert.ok(viewer.entities.getById("ms-pending-line"), "keeps 3D outline polyline");
  const marker0 = viewer.entities.getById("ms-pending-0").position.getValue(Cesium.JulianDate.now());
  const checkPos = viewer.entities.getById("ms-pending-check").position.getValue(Cesium.JulianDate.now());
  assert.equal(Cesium.Cartesian3.distance(marker0, checkPos), 0, "ms-pending-check matches marker #0 exactly");
});

test("cylinder commit converts a rejected Worker query into an actionable draft error", async () => {
  const { resolveAndCommitPlacedCylinder } = loadTsx("src/features/studio/exclusion-cylinder-commit.ts");
  const centerAnchor = makeAnchor(0, 0, 12);
  const draftRef = { current: { ...placementState.createInitialExclusionDraft(SOURCE), anchors: [centerAnchor] } };
  const sayCalls = [];
  const setDraft = (update) => {
    draftRef.current = typeof update === "function" ? update(draftRef.current) : update;
  };

  await assert.doesNotReject(() =>
    resolveAndCommitPlacedCylinder({
      center: { x: 0, y: 0 },
      radiusM: 3,
      active: true,
      isCylinder: true,
      drawingAltM: 12,
      heightM: 8,
      mission: { ...domain.emptyMission(), worldType: "3D", world: "Bridge" },
      tool: "avoid",
      draftAvoidSettings: { heightM: 8, clearanceM: 2, type: "obstacle" },
      draftRef,
      setDraft,
      resolver: {
        isWorldActive: true,
        workerStatus: "ready",
        workerError: null,
        worldIdentity: SOURCE,
        queryRay: () => Promise.reject(new Error("Worker disposed")),
        resolvePlacement: async () => assert.fail("placement must not run after query rejection"),
      },
      requestKey: "cylinder-reject-test",
      expectedSession: 1,
      currentSession: () => 1,
      commitSeq: 1,
      currentCommitSeq: () => 1,
      onCommitSequence: () => assert.fail("failed placement must not commit"),
      updateMission: () => assert.fail("failed placement must not update mission"),
      setSelection: () => {},
      clearPending: () => {},
      clearDraftCursor: () => {},
      clearDraftClosure: () => {},
      setTool: () => {},
      say: (message) => sayCalls.push(message),
    }),
  );

  assert.equal(draftRef.current.status, "error");
  assert.match(draftRef.current.diagnostic.message, /Worker disposed/);
  assert.deepEqual(draftRef.current.anchors, [centerAnchor]);
  assert.deepEqual(sayCalls, ["Worker disposed"]);
});

test("3D Exclusion ruler and drawing plane follow placement mode, Offset clicks use the ruler floor", () => {
  const shell = fs.readFileSync("src/features/studio/studio-shell-scene-viewport.tsx", "utf8");
  const viewport = fs.readFileSync("src/features/studio/studio-scene-viewport.tsx", "utf8");
  const clickFlow = fs.readFileSync("src/features/scene/scene-click-flow.ts", "utf8");
  const placement = fs.readFileSync("src/features/studio/use-exclusion-placement-resolver.ts", "utf8");
  assert.match(shell, /planeVisible:[\s\S]*exclusionPlacementMode === "surface"/);
  assert.match(viewport, /editedExclusionRuler !== null[\s\S]*exclusionPlacementMode === "surface"/);
  assert.match(clickFlow, /pickAtDrawingAltitude[\s\S]*geodeticToSurfaceEnu[\s\S]*onPickExclusionOffsetPoint/);
  assert.match(placement, /draft\.mode !== "offset"[\s\S]*setOffsetExclusionDraftFloor[\s\S]*drawing\.setPending/);
  const drawingCommands = fs.readFileSync("src/features/studio/use-mission-drawing-commands.ts", "utf8");
  const panelState = fs.readFileSync("src/features/design/use-design-panel-state.ts", "utf8");
  assert.match(drawingCommands, /findTakeoffExclusionConflict\(nextMission\)[\s\S]*Take-off is inside/);
  assert.match(drawingCommands, /findTakeoffExclusionConflict\(mission, \[zone\]\)/);
  assert.match(placement, /exclusionDraftTakeoffGate[\s\S]*commitGate/);
  assert.match(panelState, /avoidConflictsWithTakeoff[\s\S]*canSave: gate\.ok && !takeoffBlocked/);
  assert.match(
    placement,
    /drawing\.draftAvoidSettings\.clearanceM[\s\S]*effectiveStatus: takeoff\.status[\s\S]*effectiveStatusMessage: takeoff\.statusMessage/,
  );
  const inspectorContainer = fs.readFileSync("src/features/studio/studio-inspector-container.tsx", "utf8");
  const zoneDraftPanel = fs.readFileSync("src/features/design/drawing/zone-draft-panel.tsx", "utf8");
  assert.match(
    inspectorContainer,
    /nonPlacedExclusionDraftTakeoffMessage[\s\S]*nonPlacedTakeoffMessage[\s\S]*placementStatus: nonPlacedTakeoffMessage \? "collision"/,
  );
  assert.match(zoneDraftPanel, /const effectiveStatus = placementStatus \?\? exclusionPlacement\?\.status \?\? "idle"/);
  assert.match(zoneDraftPanel, /const placementMessage = statusMessage \?\? exclusionPlacement\?\.statusMessage/);
  assert.match(zoneDraftPanel, /data-testid=\{kind === "area" \? undefined : "ms-exclusion-placement-status"\}/);
  assert.doesNotMatch(zoneDraftPanel, /statusMessage=\{statusMessage \?\? exclusionPlacement\?\.statusMessage/);
});

test("Exclusion draft alert gives progressive polygon and cylinder guidance before footprint controls", () => {
  const { ZoneDraftPanel } = loadTsx("src/features/design/drawing/zone-draft-panel.tsx");
  const renderDraft = (shape, pointCount, canCommit = false, mode) =>
    renderToStaticMarkup(
      React.createElement(ZoneDraftPanel, {
        kind: "avoid",
        shape,
        pointCount,
        canCommit,
        area: { lineSpacingM: 2, orientationDeg: 0, paddingM: 0 },
        avoid: { type: "obstacle", heightM: 15, clearanceM: 2 },
        onAreaChange() {},
        onAvoidChange() {},
        onShapeChange() {},
        onCommit() {},
        onCancel() {},
        ...(mode
          ? { exclusionPlacement: { mode, minimumGapM: 2, status: "idle", onModeChange() {}, onMinimumGapChange() {} } }
          : {}),
      }),
    );
  const expected = [
    ["polygon", 0, false, "Click the scene to place at least 3 boundary points."],
    ["polygon", 1, false, "1 point placed — add at least 2 more boundary points."],
    ["polygon", 2, false, "2 points placed — add at least 1 more boundary point."],
    ["polygon", 3, false, "3 points placed — click point 1 to close."],
    ["polygon", 3, true, "Exclusion boundary ready — click Add to save."],
    ["cylinder", 0, false, "Click the scene to place center, then move and click check to set radius."],
    ["cylinder", 1, false, "Move the pointer to set the radius, then click check or Add to save."],
  ];
  for (const [shape, pointCount, canCommit, message] of expected) {
    const markup = renderDraft(shape, pointCount, canCommit);
    assert.match(markup, new RegExp(message.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.ok(markup.indexOf(message) < markup.indexOf("Footprint shape"));
    assert.match(markup, /data-testid="ms-exclusion-placement-status"/);
    assert.match(markup, /role="status"/);
  }
  const surfaceMarkup = renderDraft("polygon", 0, false, "surface");
  assert.match(surfaceMarkup, /Click on the 3D World surface to place boundary points \(min 3\)\./);
  const cylinderSurfaceMarkup = renderDraft("cylinder", 0, false, "surface");
  assert.match(
    cylinderSurfaceMarkup,
    /Click on the 3D World surface to place center, then move and click check to set radius\./,
  );
});

test("resolved polygon takeoff conflict disables Add and shows a destructive inline alert", () => {
  const { exclusionDraftTakeoffMessage } = require("../src/features/studio/exclusion-draft-takeoff.ts");
  const mission = {
    ...domain.emptyMission(),
    origin: { lng: 0, lat: 0 },
    spawn: { x: 2, y: 2 },
    takeoffAltM: 12,
    drones: [{ id: "drone-a", home: { x: 2, y: 2 }, name: "Alpha" }],
    avoids: [],
  };
  const points = [
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 0, y: 4 },
  ];
  const anchors = points.map((point) => makeAnchor(point.x, point.y, 0));
  const heightM = 20;
  const key = domain.placementInputKey(
    { points, heightM },
    { mode: "surface", minimumGapM: 2, source: SOURCE, anchors },
  );
  const draft = {
    ...placementState.createInitialExclusionDraft(SOURCE),
    anchors,
    resolved: { key, mesh: makeBoxMesh(0, 0, 0, 4, 4, 20), bottomZ: 0, topZ: 20 },
    status: "ready",
  };
  const message = exclusionDraftTakeoffMessage(mission, points, heightM, draft, 0);
  assert.match(message, /Take-off for drone-a/);
  const ZoneDraftPanel = loadTsx("src/features/design/drawing/zone-draft-panel.tsx").ZoneDraftPanel;
  const markup = renderToStaticMarkup(
    React.createElement(ZoneDraftPanel, {
      kind: "avoid",
      shape: "polygon",
      pointCount: 3,
      canCommit: false,
      placementStatus: "collision",
      statusMessage: message,
      area: { lineSpacingM: 2, orientationDeg: 0, paddingM: 0 },
      avoid: { type: "obstacle", heightM, clearanceM: 0 },
      onAreaChange() {},
      onAvoidChange() {},
      onShapeChange() {},
      onCommit() {},
      onCancel() {},
    }),
  );
  assert.match(markup, /<button[^>]*disabled=""[^>]*>Add<\/button>/);
  assert.match(markup, /role="alert"/);
  assert.match(markup, /Exclusion overlaps Take-off for drone-a/);
});

test("cylinder Exclusion takeoff conflict disables Add and shows inline alert without placement controls", () => {
  const { nonPlacedExclusionDraftTakeoffMessage } = require("../src/features/studio/exclusion-draft-takeoff.ts");
  const mission = {
    ...domain.emptyMission(),
    origin: { lng: 0, lat: 0 },
    spawn: { x: 5, y: 5 },
    takeoffAltM: 10,
    drones: [{ id: "drone-cylinder", home: { x: 5, y: 5 }, name: "Cylinder drone" }],
    avoids: [],
  };
  const message = nonPlacedExclusionDraftTakeoffMessage(mission, {
    points: [{ x: 5, y: 5 }],
    shape: "cylinder",
    cursor: { x: 7, y: 5 },
    heightM: 15,
    clearanceM: 0,
    baseAltM: 0,
  });
  assert.match(message, /Take-off for drone-cylinder/);
  const ZoneDraftPanel = loadTsx("src/features/design/drawing/zone-draft-panel.tsx").ZoneDraftPanel;
  const markup = renderToStaticMarkup(
    React.createElement(ZoneDraftPanel, {
      kind: "avoid",
      shape: "cylinder",
      pointCount: 1,
      canCommit: false,
      placementStatus: "collision",
      statusMessage: message,
      area: { lineSpacingM: 2, orientationDeg: 0, paddingM: 0 },
      avoid: { type: "obstacle", heightM: 15, clearanceM: 0 },
      onAreaChange() {},
      onAvoidChange() {},
      onShapeChange() {},
      onCommit() {},
      onCancel() {},
    }),
  );
  assert.match(markup, /<button[^>]*disabled=""[^>]*>Add<\/button>/);
  assert.match(markup, /role="alert"/);
  assert.match(markup, /Exclusion overlaps Take-off for drone-cylinder/);
  assert.match(markup, /Footprint shape/);
  assert.doesNotMatch(markup, /Placement mode/);
});

test("Offset to Snap mode transition clears synthetic anchors and all pending drawing state", () => {
  const modeHandlers = require("../src/features/studio/exclusion-draft-mode-handlers.ts");
  let draft = placementState.createInitialExclusionDraft(SOURCE);
  for (const anchor of [makeAnchor(0, 0, 5), makeAnchor(4, 0, 5), makeAnchor(0, 4, 5)])
    draft = placementState.appendExclusionDraftAnchor(draft, anchor, SOURCE).state;
  draft = placementState.switchExclusionDraftMode(draft, "offset");
  const draftRef = { current: draft };
  const cleared = [];
  const handlers = modeHandlers.exclusionDraftModeHandlers(
    draftRef,
    (update) => {
      draft = update(draft);
      draftRef.current = draft;
    },
    {
      setPending: (points) => cleared.push(["pending", points]),
      setDraftCursor: (point) => cleared.push(["cursor", point]),
      setCloseDraftAtStart: (value) => cleared.push(["close", value]),
    },
  );
  handlers.onModeChange("surface");
  assert.equal(draft.mode, "surface");
  assert.deepEqual(draft.anchors, []);
  assert.equal(draft.status, "idle");
  assert.equal(draft.resolved, null);
  assert.equal(draft.diagnostic, null);
  assert.deepEqual(cleared, [
    ["pending", []],
    ["cursor", null],
    ["close", false],
  ]);
});

test("removeExclusionDraftAnchorAt keeps anchors and solve state synchronized", () => {
  const { removeExclusionDraftAnchorAt } = require("../src/features/studio/exclusion-draft-mode-handlers.ts");
  const anchors = [makeAnchor(0, 0, 5), makeAnchor(4, 0, 5), makeAnchor(0, 4, 5), makeAnchor(4, 4, 5)];
  const draft = {
    ...placementState.createInitialExclusionDraft(SOURCE),
    mode: "offset",
    minimumGapM: 7,
    anchors,
    status: "ready",
    resolved: { key: "stale", mesh: makeBoxMesh(0, 0, 0, 1, 1, 1), bottomZ: 0, topZ: 1 },
    diagnostic: { code: "STALE_RESOLUTION", message: "stale result" },
  };

  const latestRemoved = removeExclusionDraftAnchorAt(draft, 3, SOURCE);
  assert.deepEqual(latestRemoved.anchors, anchors.slice(0, 3));
  assert.equal(latestRemoved.status, "resolving");
  assert.equal(latestRemoved.resolved, null);
  assert.equal(latestRemoved.diagnostic, null);

  const nextRemoved = removeExclusionDraftAnchorAt(latestRemoved, 2, SOURCE);
  assert.deepEqual(nextRemoved.anchors, anchors.slice(0, 2));
  assert.equal(nextRemoved.status, "idle");
  assert.equal(nextRemoved.resolved, null);
  assert.equal(nextRemoved.diagnostic, null);

  const empty = removeExclusionDraftAnchorAt({ ...draft, anchors: [anchors[0]] }, 0, SOURCE);
  assert.deepEqual(empty.anchors, []);
  assert.equal(empty.mode, "offset");
  assert.equal(empty.minimumGapM, 7);
  assert.equal(empty.status, "idle");
  assert.equal(empty.resolved, null);
  assert.equal(empty.diagnostic, null);
});

test("pending point removal rejects a settling polygon solve before effect cleanup", () => {
  const {
    applyExclusionPolygonSolveResult,
    syncRemovedExclusionDraftAnchor,
  } = require("../src/features/studio/exclusion-draft-mode-handlers.ts");
  const anchors = [makeAnchor(0, 0, 5), makeAnchor(4, 0, 5), makeAnchor(0, 4, 5)];
  const draft = {
    ...placementState.createInitialExclusionDraft(SOURCE),
    anchors,
    status: "resolving",
  };
  const requestSeqRef = { current: 0 };
  const draftRef = { current: draft };
  const state = {
    requestSeqRef,
    pickSessionRef: { current: 0 },
    draftRef,
    setDraft: (next) => {
      draftRef.current = next;
    },
  };
  const requestSeq = ++requestSeqRef.current;
  const requestKey = "polygon-recipe#1";
  const res = {
    ok: true,
    source: SOURCE,
    mesh: makeBoxMesh(0, 0, 0, 1, 1, 1),
    bottomZ: 0,
    topZ: 1,
    requestKey,
  };

  syncRemovedExclusionDraftAnchor(2, SOURCE, state);
  assert.equal(requestSeqRef.current, 2);
  assert.equal(draftRef.current.status, "idle");
  assert.equal(
    applyExclusionPolygonSolveResult({
      cancelled: false,
      requestSeq,
      currentRequestSeq: () => requestSeqRef.current,
      requestKey,
      recipeKey: "polygon-recipe",
      expectedSource: SOURCE,
      res,
      setDraft: (update) => {
        draftRef.current = update(draftRef.current);
      },
    }),
    false,
  );
  assert.equal(draftRef.current.status, "idle");
  assert.equal(draftRef.current.resolved, null);
  assert.equal(draftRef.current.anchors.length, 2);

  assert.equal(
    applyExclusionPolygonSolveResult({
      cancelled: false,
      requestSeq: requestSeqRef.current,
      currentRequestSeq: () => requestSeqRef.current,
      requestKey,
      recipeKey: "polygon-recipe",
      expectedSource: SOURCE,
      res,
      setDraft: (update) => {
        draftRef.current = update(draftRef.current);
      },
    }),
    true,
  );
  assert.equal(draftRef.current.status, "ready");
  assert.equal(draftRef.current.resolved.key, "polygon-recipe");
});

test("midpoint insertion keeps offset anchors and pending points aligned at negative floor", () => {
  const { syncInsertedExclusionDraftAnchor } = require("../src/features/studio/exclusion-draft-mode-handlers.ts");
  for (const drawingAltM of [12, -5]) {
    const draftRef = {
      current: {
        ...placementState.createInitialExclusionDraft(SOURCE),
        mode: "offset",
        anchors: [makeAnchor(1, 0, drawingAltM), makeAnchor(3, 0, drawingAltM)],
      },
    };
    let pending = [
      { x: 1, y: 0, z: drawingAltM },
      { x: 3, y: 0, z: drawingAltM },
    ];
    const state = {
      requestSeqRef: { current: 0 },
      pickSessionRef: { current: 0 },
      draftRef,
      setDraft: (next) => {
        draftRef.current = next;
      },
    };
    syncInsertedExclusionDraftAnchor({
      index: 1,
      point: { x: 2, y: 0, z: 0 },
      identity: SOURCE,
      drawingAltM,
      queryRay: async () => ({ ok: true, hit: null }),
      drawing: {
        setPending: (update) => {
          pending = update(pending);
        },
        onInsertPendingPoint: (index, point) => {
          pending = [...pending.slice(0, index), point, ...pending.slice(index)];
        },
      },
      state,
    });
    assert.deepEqual(
      draftRef.current.anchors.map((anchor) => anchor.position.x),
      [1, 2, 3],
    );
    assert.deepEqual(
      pending.map((point) => point.x),
      [1, 2, 3],
    );
    assert.equal(draftRef.current.anchors[1].position.z, drawingAltM);
    assert.equal(pending[1].z, drawingAltM);
  }
});

test("midpoint insertion snaps surface anchor and ignores a late ray hit", async () => {
  const { syncInsertedExclusionDraftAnchor } = require("../src/features/studio/exclusion-draft-mode-handlers.ts");
  const draftRef = {
    current: {
      ...placementState.createInitialExclusionDraft(SOURCE),
      anchors: [makeAnchor(1, 0, 1), makeAnchor(3, 0, 3)],
    },
  };
  let pending = [
    { x: 1, y: 0, z: 1 },
    { x: 3, y: 0, z: 3 },
  ];
  const state = {
    requestSeqRef: { current: 0 },
    pickSessionRef: { current: 0 },
    draftRef,
    setDraft: (next) => {
      draftRef.current = next;
    },
  };
  let resolveRay;
  const queryRay = () =>
    new Promise((resolve) => {
      resolveRay = resolve;
    });
  syncInsertedExclusionDraftAnchor({
    index: 1,
    point: { x: 2, y: 0, z: 2 },
    identity: SOURCE,
    drawingAltM: 0,
    queryRay,
    drawing: {
      setPending: (update) => {
        pending = update(pending);
      },
      onInsertPendingPoint: (index, point) => {
        pending = [...pending.slice(0, index), point, ...pending.slice(index)];
      },
    },
    state,
  });
  assert.equal(draftRef.current.anchors[1].position.z, 2);
  resolveRay({ ok: true, hit: makeAnchor(2, 0, 9) });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(draftRef.current.anchors[1].position.z, 9);
  assert.equal(pending[1].z, 9);

  syncInsertedExclusionDraftAnchor({
    index: 1,
    point: { x: 2, y: 0, z: 4 },
    identity: SOURCE,
    drawingAltM: 0,
    queryRay,
    drawing: {
      setPending: (update) => {
        pending = update(pending);
      },
      onInsertPendingPoint: (index, point) => {
        pending = [...pending.slice(0, index), point, ...pending.slice(index)];
      },
    },
    state,
  });
  const provisionalZ = draftRef.current.anchors[1].position.z;
  state.pickSessionRef.current += 1;
  resolveRay({ ok: true, hit: makeAnchor(2, 0, 15) });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(draftRef.current.anchors[1].position.z, provisionalZ);
  assert.equal(pending[1].z, provisionalZ);
});
