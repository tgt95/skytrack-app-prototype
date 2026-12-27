const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const domain = require("../src/domain/mission-model.ts");

function loadTs(relativePath) {
  const filename = path.resolve(__dirname, "..", relativePath);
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
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
      }).outputText,
      file,
    );
    cache.set(file, mod.exports);
    return mod.exports;
  };
  Module._load = function (request, parent, isMain) {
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

const { resolveAndCommitPlacedCylinder } = loadTs("src/features/studio/exclusion-cylinder-commit.ts");
const SOURCE = {
  worldId: "world-cylinder",
  revisionId: "1",
  assetId: "asset-cylinder",
  transformKey: "asset-cylinder:0:0:0:0:0:0:1:0",
};

function makeAnchor(x, y, z = 1) {
  return {
    frame: "MISSION_ENU_METERS",
    identity: SOURCE,
    primitiveId: "mesh-0",
    triangleIndex: 0,
    position: { x, y, z },
    normal: { x: 0, y: 0, z: 1 },
    barycentric: [1, 0, 0],
    distanceM: 5,
    side: "front",
  };
}

function makeMesh(bottomZ, topZ) {
  return {
    frame: "MISSION_ENU_METERS",
    vertices: [
      { x: -3, y: -3, z: bottomZ },
      { x: 3, y: -3, z: bottomZ },
      { x: 3, y: 3, z: bottomZ },
      { x: -3, y: 3, z: bottomZ },
      { x: -3, y: -3, z: topZ },
      { x: 3, y: -3, z: topZ },
      { x: 3, y: 3, z: topZ },
      { x: -3, y: 3, z: topZ },
    ],
    indices: [
      0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
    ],
  };
}

for (const mode of ["surface", "offset"]) {
  for (const tool of ["inclusion", "avoid"]) {
    test(`resolveAndCommitPlacedCylinder commits ${tool} cylinder in ${mode} mode with canonical placement key`, async () => {
      const center = { x: 0, y: 0, z: 2 };
      const radiusM = 2;
      const heightM = 10;
      const ring = domain.circleFootprint(center, radiusM);
      const draftRef = {
        current: {
          mode,
          minimumGapM: 1.5,
          anchors: [],
          source: SOURCE,
          status: "idle",
          resolved: null,
          diagnostic: null,
        },
      };
      const updates = [];
      const selected = [];
      let committed = 0;
      let resolvedRequest;
      const resolver = {
        worldIdentity: SOURCE,
        isWorldActive: true,
        workerStatus: "ready",
        workerError: null,
        queryRay: async () => ({ ok: true, hit: makeAnchor(0, 0, 1) }),
        resolvePlacement: async (request) => {
          resolvedRequest = request;
          return {
            ok: true,
            source: SOURCE,
            mesh: makeMesh(mode === "offset" ? 2 : 1, mode === "offset" ? 12 : 11),
            bottomZ: mode === "offset" ? 2 : 1,
            topZ: mode === "offset" ? 12 : 11,
          };
        },
      };
      const mission = {
        id: "mission-cylinder",
        worldType: "3D",
        spawn: { x: 100, y: 100, z: 0 },
        takeoffAltM: 10,
        avoids: [],
      };
      await resolveAndCommitPlacedCylinder({
        center,
        radiusM,
        active: true,
        isCylinder: true,
        drawingAltM: 2,
        heightM,
        mission,
        tool,
        draftAvoidSettings: { clearanceM: 1, heightM },
        draftRef,
        setDraft: (update) => {
          draftRef.current = typeof update === "function" ? update(draftRef.current) : update;
        },
        resolver,
        requestKey: `test-${tool}-${mode}`,
        expectedSession: 7,
        currentSession: () => 7,
        commitSeq: 3,
        currentCommitSeq: () => 3,
        onCommitSequence: () => {
          committed += 1;
        },
        updateMission: (updatedMission) => updates.push(updatedMission),
        setSelection: (selection) => selected.push(selection),
        clearPending: () => {},
        clearDraftCursor: () => {},
        clearDraftClosure: () => {},
        setTool: () => {},
        say: (message) => assert.fail(`unexpected placement message: ${message}`),
      });

      assert.equal(updates.length, 1);
      assert.equal(updates[0].avoids.length, 1);
      const zone = updates[0].avoids[0];
      const zoneKind = tool === "inclusion" ? "inclusion" : "exclusion";
      assert.equal(zone.shape, "cylinder");
      assert.equal(zone.zoneKind, zoneKind);
      const expectedKey = domain.placementInputKey(
        { points: ring, heightM },
        { mode, minimumGapM: 1.5, source: SOURCE, anchors: resolvedRequest.anchors },
      );
      assert.equal(zone.placement.resolved.key, expectedKey);
      assert.equal(
        domain.validateExclusionPlacementRecord(zone.placement, {
          points: ring,
          heightM,
          shape: "cylinder",
          zoneKind,
        }).ok,
        true,
      );
      assert.equal(selected[0].kind, "avoid");
      assert.equal(committed, 1);
    });
  }
}
