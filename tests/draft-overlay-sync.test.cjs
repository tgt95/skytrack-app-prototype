const test = require("node:test");
const assert = require("node:assert/strict");
const {
  beginDraftEntitySync,
  finishDraftEntitySync,
  syncDraftEntity,
} = require("../src/features/scene/scene-draft-entities.ts");
const { syncDraftOverlay } = require("../src/features/scene/scene-draft-sync.ts");
const { emptyMission } = require("../src/domain/mission-model.ts");
const Cesium = require("cesium");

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
