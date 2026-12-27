const test = require("node:test");
const assert = require("node:assert/strict");
const { decodeWorldSurfaceAsset } = require("../src/shared/world-surface-asset.ts");
const { extractWorldSurfaceMesh } = require("../src/shared/world-surface-mesh.ts");
const { queryWorldSurfaceRay } = require("../src/domain/exclusion-surface-query.ts");
const identity = { worldId: "world", revisionId: "revision", assetId: "asset", transformKey: "calibration" };

function glb(change = () => {}) {
  const positions = new Float32Array([0, 0, 0, 4, 0, 0, 0, 0, -4, 0, 6, 0, 4, 6, 0, 0, 6, -4]);
  const json = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    buffers: [{ byteLength: positions.byteLength }],
    bufferViews: [{ buffer: 0, byteLength: positions.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 6, type: "VEC3", min: [0, 0, -4], max: [4, 6, 0] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [{ source: 0 }],
    images: [{ uri: "https://invalid.example/no-network.png" }],
  };
  change(json);
  const encoded = Buffer.from(JSON.stringify(json));
  const jsonLength = Math.ceil(encoded.length / 4) * 4;
  const result = Buffer.alloc(12 + 8 + jsonLength + 8 + positions.byteLength);
  result.writeUInt32LE(0x46546c67, 0);
  result.writeUInt32LE(2, 4);
  result.writeUInt32LE(result.length, 8);
  result.writeUInt32LE(jsonLength, 12);
  result.writeUInt32LE(0x4e4f534a, 16);
  result.fill(0x20, 20, 20 + jsonLength);
  encoded.copy(result, 20);
  result.writeUInt32LE(positions.byteLength, 20 + jsonLength);
  result.writeUInt32LE(0x004e4942, 24 + jsonLength);
  Buffer.from(positions.buffer).copy(result, 28 + jsonLength);
  return result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength);
}
const ray = (z, dz) => ({ origin: { x: 1, y: 1, z }, direction: { x: 0, y: 0, z: dz } });
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);

test("geometry-only GLB decode never loads images/network and keeps floor/roof provenance", async () => {
  const previousFetch = global.fetch;
  let requests = 0;
  global.fetch = () => {
    requests++;
    throw new Error("Network must not be used.");
  };
  let result;
  try {
    result = await decodeWorldSurfaceAsset(glb(), identity);
  } finally {
    global.fetch = previousFetch;
  }
  assert.equal(result.ok, true, JSON.stringify(result));
  const { asset } = result;
  assert.equal(requests, 0);
  assert.equal(asset.triangleCount, 2);
  const inside = asset.queryRay(ray(2, -1));
  const above = asset.queryRay(ray(10, -1));
  assert.equal(inside.ok, true);
  assert.equal(inside.hit.triangleIndex, 0);
  assert.equal(above.hit.triangleIndex, 1);
  close(inside.hit.position.z, 0);
  close(above.hit.position.z, 6);
  assert.deepEqual(inside.hit.identity, identity);
  assert.equal(asset.queryRay(ray(10, 1)).hit, null);
  assert.equal(asset.queryRay(ray(2, -1), { maxDistanceM: 1 }).hit, null);
  assert.equal(asset.queryRay(ray(2, -1), { side: "back" }).hit, null);
  const snapshot = asset.extractRegion({ boundsXY: { minX: 0, minY: 0, maxX: 2, maxY: 2 }, maxTriangles: 10 });
  assert.equal(snapshot.ok, true);
  assert.equal(snapshot.mesh.triangles[0].primitiveId, inside.hit.primitiveId);
  assert.equal(snapshot.mesh.triangles[0].triangleIndex, inside.hit.triangleIndex);
  let geometries = 0;
  let materials = 0;
  asset.root.traverse((value) => {
    if (!value.isMesh) return;
    value.geometry.addEventListener("dispose", () => geometries++);
    value.material.addEventListener("dispose", () => materials++);
  });
  asset.dispose();
  asset.dispose();
  assert.equal(geometries, 1);
  assert.equal(materials, 1);
  assert.equal(asset.queryRay(ray(2, -1)).error, "INVALID_MESH");
  assert.equal(asset.extractRegion().ok, false);
});

test("calibrated Raycaster hits match detached B1 queries through nested node transforms", async () => {
  const calibration = {
    groundOffsetX: 4,
    groundOffsetY: -2,
    groundOffsetZ: 3,
    groundRollDeg: 12,
    groundTiltDeg: -7,
    groundYawDeg: 20,
    scale: 2,
    northDeg: 25,
  };
  const decoded = await decodeWorldSurfaceAsset(
    glb((json) => {
      json.nodes = [
        { children: [1], translation: [1, 2, 3] },
        { mesh: 0, translation: [2, 0, -1] },
      ];
    }),
    identity,
    calibration,
  );
  assert.equal(decoded.ok, true);
  const { asset } = decoded;
  const snapshot = extractWorldSurfaceMesh(asset.root, identity, calibration);
  assert.equal(snapshot.ok, true);
  const triangle = snapshot.mesh.triangles[0];
  const point = {
    x: (triangle.a.x + triangle.b.x + triangle.c.x) / 3,
    y: (triangle.a.y + triangle.b.y + triangle.c.y) / 3,
    z: (triangle.a.z + triangle.b.z + triangle.c.z) / 3,
  };
  const testRay = { origin: { x: point.x, y: point.y, z: point.z + 1 }, direction: { x: 0, y: 0, z: -1 } };
  const expected = queryWorldSurfaceRay(snapshot.mesh, testRay).hit;
  const actual = asset.queryRay(testRay).hit;
  assert.ok(expected && actual);
  assert.equal(actual.primitiveId, expected.primitiveId);
  assert.equal(actual.triangleIndex, expected.triangleIndex);
  assert.equal(actual.side, expected.side);
  for (const axis of ["x", "y", "z"]) {
    close(actual.position[axis], expected.position[axis]);
    close(actual.normal[axis], expected.normal[axis]);
  }
  actual.barycentric.forEach((value, i) => close(value, expected.barycentric[i]));
  close(actual.distanceM, expected.distanceM);
  calibration.scale = 100;
  calibration.groundOffsetZ = 500;
  const retained = asset.extractRegion();
  assert.equal(retained.ok, true);
  assert.deepEqual(retained.mesh.triangles[0], snapshot.mesh.triangles[0], "asset retains its original calibration");
  asset.dispose();
});

test("invalid/external/compressed/deformed assets fail before network or partial geometry", async () => {
  assert.equal((await decodeWorldSurfaceAsset(new ArrayBuffer(0), identity)).error.code, "INVALID_GLB");
  assert.equal((await decodeWorldSurfaceAsset(glb(), { ...identity, assetId: "" })).error.code, "INVALID_IDENTITY");
  assert.equal(
    (
      await decodeWorldSurfaceAsset(
        glb((json) => {
          json.buffers[0].uri = "outside.bin";
        }),
        identity,
      )
    ).error.code,
    "EXTERNAL_RESOURCE",
  );
  assert.equal(
    (
      await decodeWorldSurfaceAsset(
        glb((json) => {
          json.meshes[0].primitives[0].extensions = { KHR_draco_mesh_compression: {} };
        }),
        identity,
      )
    ).error.code,
    "UNSUPPORTED_ASSET",
  );
  assert.equal(
    (
      await decodeWorldSurfaceAsset(
        glb((json) => {
          json.meshes[0].primitives[0].targets = [];
        }),
        identity,
      )
    ).error.code,
    "UNSUPPORTED_ASSET",
  );
  assert.equal(
    (
      await decodeWorldSurfaceAsset(
        glb((json) => {
          json.animations = [{}];
        }),
        identity,
      )
    ).error.code,
    "UNSUPPORTED_ASSET",
  );
});

test("fully invisible materials stay unqueryable and unresolved alpha masks fail explicitly", async () => {
  const hidden = await decodeWorldSurfaceAsset(
    glb((json) => {
      json.materials[0].alphaMode = "BLEND";
      json.materials[0].pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 0];
    }),
    identity,
  );
  assert.equal(hidden.ok, true);
  assert.equal(hidden.asset.queryRay(ray(10, -1)).hit, null);
  assert.equal(hidden.asset.extractRegion().error.code, "EMPTY_MESH");
  hidden.asset.dispose();
  const mask = await decodeWorldSurfaceAsset(
    glb((json) => {
      json.materials[0].alphaMode = "MASK";
    }),
    identity,
  );
  assert.equal(mask.error.code, "UNSUPPORTED_ASSET");
});

test("cancellation prevents a stale owned asset from escaping, including Blob read", async () => {
  const aborted = new AbortController();
  aborted.abort();
  assert.equal(
    (await decodeWorldSurfaceAsset(glb(), identity, undefined, { signal: aborted.signal })).error.code,
    "CANCELLED",
  );
  const controller = new AbortController();
  const input = new Blob([glb()]);
  const read = input.arrayBuffer.bind(input);
  input.arrayBuffer = async () => {
    const buffer = await read();
    controller.abort();
    return buffer;
  };
  assert.equal(
    (await decodeWorldSurfaceAsset(input, identity, undefined, { signal: controller.signal })).error.code,
    "CANCELLED",
  );
  const duringParse = new AbortController();
  const pending = decodeWorldSurfaceAsset(glb(), identity, undefined, { signal: duringParse.signal });
  queueMicrotask(() => duringParse.abort());
  assert.equal((await pending).error.code, "CANCELLED");
});
