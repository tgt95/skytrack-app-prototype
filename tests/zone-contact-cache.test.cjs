const test = require("node:test");
const assert = require("node:assert/strict");
const Cesium = require("cesium");
const { sampleZoneWorldHeights } = require("../src/features/scene/zone-contact-surface.ts");

function createViewer() {
  let samples = 0;
  let visibilityWrites = 0;
  const worldPrimitive = { _msSurfaceRole: "world", ready: true, show: true };
  const otherPrimitive = { _show: true };
  Object.defineProperty(otherPrimitive, "show", {
    get() {
      return this._show;
    },
    set(value) {
      visibilityWrites += 1;
      this._show = value;
    },
  });
  const viewer = {
    scene: {
      sampleHeightSupported: true,
      globe: { show: true },
      primitives: { length: 2, get: (index) => [worldPrimitive, otherPrimitive][index] },
      sampleHeight() {
        samples += 1;
        return 100 + samples;
      },
    },
    counts: () => ({ samples, visibilityWrites }),
  };
  return viewer;
}

test("zone world height cache skips sampling and visibility changes on complete hits", () => {
  const viewer = createViewer();
  const origin = { lat: 37, lng: -122, alt: 0 };
  const points = [
    { x: 0, y: 0 },
    { x: 1.2, y: 3.4 },
  ];
  const first = sampleZoneWorldHeights(viewer, Cesium, origin, points, true, "world-a", "3D");
  const afterMiss = viewer.counts();
  const second = sampleZoneWorldHeights(viewer, Cesium, origin, points, true, "world-a", "3D");

  assert.deepEqual(first, [101, 102]);
  assert.deepEqual(second, first);
  assert.deepEqual(viewer.counts(), afterMiss);
  assert.equal(afterMiss.samples, 2);
  assert.equal(afterMiss.visibilityWrites, 2);
});

test("zone world height cache samples only missing points and invalidates on surface changes", () => {
  const viewer = createViewer();
  const origin = { lat: 37, lng: -122, alt: 0 };
  const first = sampleZoneWorldHeights(viewer, Cesium, origin, [{ x: 0, y: 0 }], true, "world-a", "3D");
  const mixed = sampleZoneWorldHeights(
    viewer,
    Cesium,
    origin,
    [
      { x: 0.02, y: 0 },
      { x: 4, y: 0 },
    ],
    true,
    "world-a",
    "3D",
  );
  const afterMixed = viewer.counts();
  const changedSurface = sampleZoneWorldHeights(viewer, Cesium, origin, [{ x: 0, y: 0 }], true, "world-b", "3D");

  assert.equal(mixed[0], first[0], "points within the 0.1 m quantization cell reuse the cached value");
  assert.equal(afterMixed.samples, 2);
  assert.deepEqual(viewer.counts(), { samples: 3, visibilityWrites: 6 });
  assert.equal(changedSurface[0], 103);
});
