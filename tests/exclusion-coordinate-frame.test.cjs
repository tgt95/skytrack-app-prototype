const test = require("node:test");
const assert = require("node:assert/strict");
const {
  geodeticToSurfaceEnu,
  missionPointToSurfaceEnu,
  exclusionTerrainElevation,
} = require("../src/domain/exclusion-coordinate-frame.ts");
const { enuToLngLat } = require("../src/domain/geo-math.ts");
const origin = { lat: 36.1, lng: -86.4 };
async function cesiumFrame() {
  const base = "../node_modules/@cesium/engine/Source";
  const [C, M, T] = await Promise.all([
    import(`${base}/Core/Cartesian3.js`),
    import(`${base}/Core/Matrix4.js`),
    import(`${base}/Core/Transforms.js`),
  ]);
  return { C: C.default, M: M.default, T: T.default };
}
function close(a, b) {
  for (const axis of ["x", "y", "z"])
    assert.ok(Math.abs(a[axis] - b[axis]) < 2e-8, `${axis}: ${a[axis]} vs ${b[axis]}`);
}
test("new geometry frame matches rendered WGS84 tangent positions including curvature", async () => {
  const { C, M, T } = await cesiumFrame();
  const inverse = M.inverse(T.eastNorthUpToFixedFrame(C.fromDegrees(origin.lng, origin.lat, 0)), new M());
  for (const [x, y, height] of [
    [0, 0, 0],
    [1500, -1900, 22],
    [-1900, 1800, -7],
    [3, 4, 15],
  ]) {
    const geo = enuToLngLat(x, y, origin);
    const expected = M.multiplyByPoint(inverse, C.fromDegrees(geo.lng, geo.lat, height), new C());
    close(geodeticToSurfaceEnu(geo.lng, geo.lat, height, origin), expected);
    close(missionPointToSurfaceEnu({ origin, spawn: { x: 0, y: 0 } }, { x, y, z: height }), expected);
  }
});
test("route altitude includes DEM, Home elevation and optional actual scene resolver exactly once", () => {
  const terrain = {
    bbox: [-87, 35, -85, 37],
    gridSize: 2,
    elevationsM: [2, 2, 2, 2],
    baseElevationM: 100,
    widthM: 100,
    sourceFileName: "a",
    center: { lat: 36, lon: -86 },
    horizontalReference: "a",
    verticalReference: "a",
  };
  assert.equal(exclusionTerrainElevation(terrain, -86, 36), 102);
  assert.equal(exclusionTerrainElevation(terrain, -88, 36), 100);
  const m = { origin, spawn: { x: 0, y: 0 }, terrainLayer: terrain };
  close(missionPointToSurfaceEnu(m, { x: 0, y: 0, z: 4 }), geodeticToSurfaceEnu(origin.lng, origin.lat, 106, origin));
  close(
    missionPointToSurfaceEnu({ ...m, worldHome: { groundElevationM: 8 } }, { x: 0, y: 0, z: 4 }),
    geodeticToSurfaceEnu(origin.lng, origin.lat, 12, origin),
  );
  close(
    missionPointToSurfaceEnu(m, { x: 0, y: 0, z: 4 }, () => 9),
    geodeticToSurfaceEnu(origin.lng, origin.lat, 13, origin),
  );
});
