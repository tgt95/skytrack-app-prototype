const test = require("node:test");
const assert = require("node:assert/strict");
const Cesium = require("cesium");
const { emptyMission } = require("../src/domain/mission-model.ts");
const { createSurfacePick } = require("../src/features/scene/scene-surface-pick.ts");

test("visible ground lookup indexes terrain cells and memoizes repeated coordinates", () => {
  const triangles = [];
  for (let index = 0; index < 100; index += 1) {
    const lng = index * 0.001;
    triangles.push([
      Cesium.Cartesian3.fromDegrees(lng, 0, 10),
      Cesium.Cartesian3.fromDegrees(lng + 0.0002, 0, 10),
      Cesium.Cartesian3.fromDegrees(lng, 0.0002, 10),
    ]);
  }
  const originalRayTriangle = Cesium.IntersectionTests.rayTriangle;
  let intersections = 0;
  let groundSamples = 0;
  Cesium.IntersectionTests.rayTriangle = (...args) => {
    intersections += 1;
    return originalRayTriangle(...args);
  };
  try {
    const mission = emptyMission();
    const viewer = {
      scene: {
        globe: {
          getHeight: () => {
            groundSamples += 1;
            return 2;
          },
        },
      },
    };
    const surface = createSurfacePick({
      viewer,
      Cesium,
      missionRef: { current: mission },
      drawAltRef: { current: 0 },
      worldTerrainTrianglesRef: { current: triangles },
      canvasPositionFromClient: () => new Cesium.Cartesian2(),
    });
    const point = Cesium.Cartesian3.fromDegrees(0.0001, 0.0001, 50);
    const firstHeight = surface.visibleGroundHeightAt(point);
    const firstCount = intersections;
    assert.ok(firstCount > 0);
    assert.ok(firstCount < triangles.length);
    assert.equal(surface.visibleGroundHeightAt(point), firstHeight);
    assert.equal(intersections, firstCount);
    assert.equal(groundSamples, 1);
    surface.visibleGroundHeightAt(Cesium.Cartesian3.fromDegrees(2, 2, 50));
    assert.equal(intersections, firstCount);
    assert.equal(groundSamples, 2);
  } finally {
    Cesium.IntersectionTests.rayTriangle = originalRayTriangle;
  }
});
