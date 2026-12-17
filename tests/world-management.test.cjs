const test = require("node:test");
const assert = require("node:assert/strict");
const world = require("../src/domain/world-management.ts");
const {
  missionStudioRouteKey,
  missionStudioRoutePath,
  parseMissionStudioRoute,
} = require("../src/features/library/router.ts");

test("world weight thresholds classify triangle and texture budgets", () => {
  assert.equal(world.classifyWorldWeight(500_000, 512), "light");
  assert.equal(world.classifyWorldWeight(2_000_000, 2_048), "medium");
  assert.equal(world.classifyWorldWeight(2_000_001, 0), "heavy");
  assert.equal(world.classifyWorldWeight(1, 513), "medium");
});

test("world checklist reports upload blockers and pass count", () => {
  const metrics = {
    fileSizeBytes: 1,
    gltfVersion: 2,
    generator: "test",
    triangles: 20,
    vertices: 30,
    meshes: 1,
    materials: 1,
    textures: 0,
    maxTextureWidth: 0,
    maxTextureHeight: 0,
    estimatedTextureMemoryMb: 0,
    nodes: 1,
    collisionTriangles: 0,
    bboxM: { x: 1, y: 2, z: 3 },
    animationCount: 1,
    cameraCount: 0,
    lightCount: 0,
    hasEmbeddedScripts: false,
    decoderExtensions: [],
    emptyPrimitiveCount: 0,
  };
  const result = world.evaluateWorldChecklist(metrics);
  assert.deepEqual(result.blockers, ["animations"]);
  assert.equal(result.totalCount, result.groups.length);
  assert.equal(result.passCount, result.groups.filter((group) => group.status === "pass").length);
});

test("world revision defaults normalize invalid values and retain finite geometry", () => {
  const revision = world.createDefaultWorldRevision({ x: 4, y: 5, z: 6 }, "Tuan");
  assert.equal(revision.revision, 1);
  assert.equal(revision.savedBy, "Tuan");
  assert.equal(revision.params.flatGroundCollisionOnly, false);
  assert.deepEqual(revision.params.bboxM, { x: 4, y: 5, z: 6 });
  assert.deepEqual(
    world.normalizeWorldRevisionParams({
      scale: NaN,
      spawnM: { x: 1, y: Infinity, z: 3 },
    }).spawnM,
    { x: 1, y: 0, z: 3 },
  );
  assert.equal(world.normalizeWorldRevisionParams({ scale: -4 }).scale, 0.000001);
});

test("scale measurement and bounding-box scaling are deterministic", () => {
  assert.deepEqual(world.computeScaleFromTwoPoints({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }, 10), {
    measuredM: 5,
    factor: 2,
  });
  assert.deepEqual(world.applyUniformScaleToBbox({ x: 2, y: 3, z: 4 }, 2), {
    x: 4,
    y: 6,
    z: 8,
  });
  assert.equal(world.computeScaleFromTwoPoints({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 5).factor, 1);
});

test("world editor history supports no-op, undo, redo, and branch edits", () => {
  const initial = { offset: 0 };
  const noOp = world.applyWorldEditorEdit(world.createWorldEditorHistory(initial), { offset: 0 });
  assert.equal(noOp.past.length, 0);
  const edited = world.applyWorldEditorEdit(noOp, { offset: 4 });
  assert.equal(world.canUndoWorldEditor(edited), true);
  const undone = world.undoWorldEditorEdit(edited);
  assert.deepEqual(undone.present, initial);
  assert.equal(world.canRedoWorldEditor(undone), true);
  const redone = world.redoWorldEditorEdit(undone);
  assert.deepEqual(redone.present, { offset: 4 });
  assert.equal(world.applyWorldEditorEdit(undone, { offset: 2 }).future.length, 0);
});

test("Gazebo package XML escapes names and includes revision geometry", () => {
  const revision = world.createDefaultWorldRevision({ x: 2, y: 3, z: 4 }, "Tuan & Co");
  revision.params.scale = 2;
  const files = world.generateGazeboSdfPackageFiles({
    worldCode: "wld_test",
    name: "Hill <North>",
    glbFileName: "world.glb",
    revision,
  });
  assert.match(files.modelConfig, /Hill &lt;North&gt;/);
  assert.match(files.modelConfig, /Tuan &amp; Co/);
  assert.match(files.modelSdf, /model:\/\/wld_test\/world.glb/);
  assert.match(files.modelSdf, /<size>4 6 8<\/size>/);
});

test("world routes parse, serialize, and map to stable route keys", () => {
  const routes = [
    [
      {
        kind: "library",
        section: "worlds",
        worldView: { mode: "detail", worldId: "world / alpha" },
      },
      "/worlds/world%20%2F%20alpha",
      "library.worlds.detail",
    ],
    [
      {
        kind: "library",
        section: "worlds",
        worldView: { mode: "edit", worldId: "wld_2" },
      },
      "/worlds/wld_2/edit",
      "library.worlds.edit",
    ],
    [
      {
        kind: "library",
        section: "worlds",
        worldView: { mode: "reconstruct", worldId: "wld_3" },
      },
      "/worlds/wld_3/reconstruct",
      "library.worlds.reconstruct",
    ],
  ];
  for (const [route, pathname, key] of routes) {
    assert.deepEqual(parseMissionStudioRoute(pathname), route);
    assert.equal(missionStudioRoutePath(route), pathname);
    assert.equal(missionStudioRouteKey(route), key);
  }
  assert.deepEqual(parseMissionStudioRoute("/worlds"), {
    kind: "library",
    section: "worlds",
  });
  assert.deepEqual(parseMissionStudioRoute("/worlds/wld_2/edit/extra"), {
    kind: "not-found",
    pathname: "/worlds/wld_2/edit/extra",
  });
});

test("world library helpers normalize records without mutating storage inputs", () => {
  const {
    resolveWorldDetails,
    computeWorkspaceWorldStorage,
    SHARED_WORKSPACE_WORLDS,
    duplicateSharedWorldRecord,
    appendWorldRevision,
    worldRevisionFor,
    updateWorldSyncStatus,
    worldsForLibraryTab,
  } = require("../src/features/library/database/world-management-store.ts");
  const stored = {
    id: "world-a",
    workspaceId: "workspace-a",
    name: "Local",
    location: "",
    status: "Draft",
    sourceType: "none",
    sourceMissionId: "",
    sourceMissionLabel: "",
    sourceFlightReference: "",
    reconstructionReference: "",
    note: "",
    glbFileSize: 1024,
  };
  const resolved = resolveWorldDetails(stored);
  assert.match(resolved.worldCode, /^wld_[A-Z0-9]{6}$/);
  assert.equal(resolved.lane, "bundled");
  assert.equal(resolved.syncStatus, "local");
  assert.equal(stored.worldCode, undefined);
  assert.deepEqual(computeWorkspaceWorldStorage([stored]), {
    localBytes: 1024,
    cloudBytes: 0,
    cloudAllowanceBytes: 10 * 1024 ** 3,
    cloudPercent: 0,
  });
  assert.equal(SHARED_WORKSPACE_WORLDS.length, 2);
  const ownerShared = {
    ...stored,
    id: "owner-shared",
    sharedToWorkspace: true,
    name: "Owner shared",
  };
  const ownerPrivate = {
    ...stored,
    id: "owner-private",
    sharedToWorkspace: false,
  };
  const sharedTab = worldsForLibraryTab([ownerShared, ownerPrivate], "shared");
  assert.equal(
    sharedTab.some((item) => item.id === ownerShared.id),
    true,
  );
  assert.equal(
    sharedTab.some((item) => item.id === ownerPrivate.id),
    false,
  );
  assert.equal(worldsForLibraryTab([ownerShared, ownerPrivate], "mine").length, 2);
  assert.equal(
    worldsForLibraryTab([SHARED_WORKSPACE_WORLDS[0], ownerShared], "shared").filter(
      (item) => item.id === ownerShared.id,
    ).length,
    1,
  );
  const copy = duplicateSharedWorldRecord(SHARED_WORKSPACE_WORLDS[0], "workspace-a", "Tuan", "copy-1");
  assert.equal(copy.workspaceId, "workspace-a");
  assert.equal(copy.sharedToWorkspace, false);
  assert.equal(copy.syncStatus, "local");
  const revisionParams = { ...resolved.revisions[0].params, groundOffsetZ: 3 };
  const revised = appendWorldRevision(resolved, revisionParams, "Ground aligned", "Tuan");
  assert.equal(revised.worldCode, resolved.worldCode);
  assert.equal(revised.activeRevision, 2);
  assert.equal(worldRevisionFor(revised, 2).params.groundOffsetZ, 3);
  assert.equal(worldRevisionFor(revised, 1).revision, 1);
  const uploading = updateWorldSyncStatus(revised, "syncing");
  const synced = updateWorldSyncStatus(uploading, "synced");
  const failed = updateWorldSyncStatus(uploading, "failed");
  assert.equal(uploading.syncStatus, "syncing");
  assert.equal(synced.syncStatus, "synced");
  assert.equal(synced.sharedToWorkspace, true);
  assert.equal(failed.syncStatus, "failed");
});

test("active revision resolves the Cesium scene transform parameters", () => {
  assert.deepEqual(
    world.worldTransformFromRevision({
      groundOffsetZ: 2,
      groundTiltDeg: 5,
      scale: 1.5,
      geo: { lat: 1, lon: 2, altM: 0, northDeg: 12 },
    }),
    {
      groundOffsetX: 0,
      groundOffsetY: 0,
      groundOffsetZ: 2,
      groundRollDeg: 0,
      groundTiltDeg: 5,
      groundYawDeg: 0,
      scale: 1.5,
      northDeg: 12,
    },
  );
  assert.deepEqual(
    world.worldTransformFromRevision({
      groundOffsetZ: 0,
      groundTiltDeg: 0,
      scale: 1,
    }),
    {
      groundOffsetX: 0,
      groundOffsetY: 0,
      groundOffsetZ: 0,
      groundRollDeg: 0,
      groundTiltDeg: 0,
      groundYawDeg: 0,
      scale: 1,
      northDeg: 0,
    },
  );
});

test("Library route adapter forwards World sub-route navigation", () => {
  const { createLibraryNavigate, libraryRouteState } = require("../src/features/studio/library-route-navigation.ts");
  const current = {
    kind: "library",
    section: "worlds",
    worldView: { mode: "detail", worldId: "wld_1" },
  };
  assert.deepEqual(libraryRouteState(current).worldView, current.worldView);
  let navigated;
  createLibraryNavigate(current, (route) => {
    navigated = route;
  })("worlds", null, undefined, {
    mode: "edit",
    worldId: "wld_1",
    step: "ground",
  });
  assert.deepEqual(navigated.worldView, {
    mode: "edit",
    worldId: "wld_1",
    step: "ground",
  });
});

test("local GLB inspection reads binary JSON and handles empty-geometry fallback", async () => {
  const { inspectWorldGlbBuffer } = require("../src/features/library/database/world-glb-inspector.ts");
  const json = Buffer.from(
    JSON.stringify({
      asset: {
        version: "2.0",
        generator: "world-test",
        extras: { scripts: ["embedded"] },
      },
      scene: 0,
      scenes: [{}],
    }),
  );
  const paddedLength = Math.ceil(json.length / 4) * 4;
  const buffer = Buffer.alloc(12 + 8 + paddedLength);
  buffer.writeUInt32LE(0x46546c67, 0);
  buffer.writeUInt32LE(2, 4);
  buffer.writeUInt32LE(buffer.length, 8);
  buffer.writeUInt32LE(paddedLength, 12);
  buffer.writeUInt32LE(0x4e4f534a, 16);
  json.copy(buffer, 20);
  buffer.fill(0x20, 20 + json.length);
  const result = await inspectWorldGlbBuffer(
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
    buffer.length,
  );
  assert.equal(result.metrics.generator, "world-test");
  assert.equal(result.metrics.hasEmbeddedScripts, true);
  assert.deepEqual(result.metrics.bboxM, { x: 0, y: 0, z: 0 });
  assert.equal(result.groundCandidates[0].id, "ground-bounds-bottom");
});

test("local GLB inspection reports tilted ground candidate normals", async () => {
  const { inspectWorldGlbBuffer } = require("../src/features/library/database/world-glb-inspector.ts");
  const vertices = Buffer.alloc(60);
  [
    [0, 0, 0],
    [1, Math.sqrt(1 / 3), 0],
    [0, 0, 1],
    [1, Math.sqrt(1 / 3), 1],
  ]
    .flat()
    .forEach((value, index) => vertices.writeFloatLE(value, index * 4));
  [0, 2, 1, 1, 2, 3].forEach((value, index) => vertices.writeUInt16LE(value, 48 + index * 2));
  const document = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    buffers: [{ byteLength: vertices.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 48, target: 34962 },
      { buffer: 0, byteOffset: 48, byteLength: 12, target: 34963 },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 4,
        type: "VEC3",
        min: [0, 0, 0],
        max: [1, Math.sqrt(1 / 3), 1],
      },
      { bufferView: 1, componentType: 5123, count: 6, type: "SCALAR" },
    ],
  };
  const json = Buffer.from(JSON.stringify(document));
  const jsonLength = Math.ceil(json.length / 4) * 4;
  const totalLength = 12 + 8 + jsonLength + 8 + vertices.length;
  const glb = Buffer.alloc(totalLength);
  glb.writeUInt32LE(0x46546c67, 0);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(totalLength, 8);
  glb.writeUInt32LE(jsonLength, 12);
  glb.writeUInt32LE(0x4e4f534a, 16);
  json.copy(glb, 20);
  glb.fill(0x20, 20 + json.length, 20 + jsonLength);
  const binaryHeader = 20 + jsonLength;
  glb.writeUInt32LE(vertices.length, binaryHeader);
  glb.writeUInt32LE(0x004e4942, binaryHeader + 4);
  vertices.copy(glb, binaryHeader + 8);
  const result = await inspectWorldGlbBuffer(
    glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength),
    glb.length,
  );
  const normal = result.groundCandidates[0].normalYUp;
  assert.ok(normal.x < -0.4);
  assert.ok(normal.y < 0.95);
  assert.ok(Math.abs(Math.hypot(normal.x, normal.y, normal.z) - 1) < 1e-6);
});
