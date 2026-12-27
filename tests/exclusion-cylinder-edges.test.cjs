const test = require("node:test");
const assert = require("node:assert/strict");
const Cesium = require("cesium");
const { addExclusionVolumeEdges } = require("../src/features/scene/exclusion-volume-edges.ts");
const { renderPlacedAvoidVolume } = require("../src/features/scene/exclusion-volume-mesh.ts");

function boxMesh() {
  return {
    frame: "MISSION_ENU_METERS",
    vertices: [
      { x: 0, y: 0, z: 0 },
      { x: 4, y: 0, z: 0 },
      { x: 4, y: 4, z: 0 },
      { x: 0, y: 4, z: 0 },
      { x: 0, y: 0, z: 8 },
      { x: 4, y: 0, z: 8 },
      { x: 4, y: 4, z: 8 },
      { x: 0, y: 4, z: 8 },
    ],
    indices: [
      0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
    ],
  };
}

function makeHarness() {
  const primitives = [];
  const collection = {
    add(primitive) {
      primitives.push(primitive);
      return primitive;
    },
    remove(primitive) {
      const index = primitives.indexOf(primitive);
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
      Object.assign(this, options);
    }
  }
  class GeometryInstance {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  class PerInstanceColorAppearance {
    constructor(options) {
      Object.assign(this, options);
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
  const fakeCesium = {
    ...Cesium,
    PolylineCollection,
    Primitive,
    GeometryInstance,
    PerInstanceColorAppearance,
    Geometry,
    GeometryAttribute,
    Material: { fromType: (_type, uniforms) => ({ uniforms }) },
    ColorGeometryInstanceAttribute: { fromColor: (color) => color },
    BoundingSphere: { fromVertices: () => ({}) },
  };
  return { viewer: { scene: { primitives: collection } }, primitives, Cesium: fakeCesium };
}

test("polygon volume edges keep every vertical corner and both closed rims", () => {
  const { viewer, primitives, Cesium: fakeCesium } = makeHarness();
  addExclusionVolumeEdges({
    viewer,
    Cesium: fakeCesium,
    mesh: boxMesh(),
    positions: new Float64Array(24),
    outlineColor: Cesium.Color.RED,
    role: "exclusion-volume-committed",
    surfaceId: "polygon",
    key: "polygon",
    omitVerticalEdges: false,
  });
  assert.equal(primitives[0].lines.length, 6);
});

test("cylinder volume edges render only the bottom and top rims", () => {
  const { viewer, primitives, Cesium: fakeCesium } = makeHarness();
  addExclusionVolumeEdges({
    viewer,
    Cesium: fakeCesium,
    mesh: boxMesh(),
    positions: new Float64Array(24),
    outlineColor: Cesium.Color.RED,
    role: "exclusion-volume-committed",
    surfaceId: "cylinder",
    key: "cylinder",
    omitVerticalEdges: true,
  });
  assert.equal(primitives[0].lines.length, 2);
});

test("placed cylinder passes the two-rim edge mode", () => {
  const { viewer, primitives, Cesium: fakeCesium } = makeHarness();
  const mesh = boxMesh();
  renderPlacedAvoidVolume(
    viewer,
    fakeCesium,
    { lat: 34.05, lng: -117.16 },
    { id: "cylinder", shape: "cylinder", placement: { resolved: { key: "cylinder-v1", mesh } } },
    false,
    Cesium.Color.RED,
    Cesium.Color.RED,
    new Set(),
  );
  assert.equal(primitives.length, 2);
  assert.equal(primitives[1].lines.length, 2);
});
