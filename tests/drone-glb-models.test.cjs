const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const {
  BUNDLED_DRONE_ASSETS,
  FALLBACK_FPV_DRONE_URL,
  bundledDroneAssetById,
  bundledDroneAssetForDroneId,
  isBundledDroneAssetId,
  resolveDroneProfileThumbnail,
} = require("../src/features/library/database/bundled-drone-assets.ts");
const {
  DRONE_DB_KEY,
  DRONE_DB_VERSION,
  loadDroneProfiles,
  newDroneProfile,
} = require("../src/features/library/database/drone-store.ts");
const { seedDroneProfiles } = require("../src/features/library/database/drone-store-fixtures.ts");
const {
  FALLBACK_FPV_VISUAL_SPEC,
  resolveMissionDroneVisual,
  resolveMissionDroneVisuals,
} = require("../src/features/studio/resolve-mission-drone-visual.ts");

function withLocalStorage(initialEntries, run) {
  const values = new Map(initialEntries);
  const storage = {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
  const prevStorage = Object.getOwnPropertyDescriptor(global, "localStorage");
  const prevWindow = Object.getOwnPropertyDescriptor(global, "window");
  Object.defineProperty(global, "localStorage", { configurable: true, value: storage });
  Object.defineProperty(global, "window", { configurable: true, value: { localStorage: storage } });
  try {
    return run(values);
  } finally {
    if (prevStorage) Object.defineProperty(global, "localStorage", prevStorage);
    else delete global.localStorage;
    if (prevWindow) Object.defineProperty(global, "window", prevWindow);
    else delete global.window;
  }
}

test("bundled-drone-assets maps the 4 real GLBs and exposes FPV fallback", () => {
  assert.equal(BUNDLED_DRONE_ASSETS.length, 4);
  assert.deepEqual(
    BUNDLED_DRONE_ASSETS.map((item) => [item.droneId, item.id, item.fileName, item.defaultRotationDegrees, item.scale]),
    [
      ["mini-pro-v6", "bundled-drone-mini-pro-v6", "mini-pro-v6.glb", 0, 1],
      ["matrice-4e", "bundled-drone-matrice-4-series", "dji-matrice-4-series.glb", 0, 1],
      ["dji-air-2s", "bundled-drone-dji-air-2s", "dji-air-2s.glb", 0, 1],
      ["dji-matrice-t300", "bundled-drone-dji-matrice-t300", "dji-matrice-t300.glb", 0, 1],
    ],
  );
  assert.equal(isBundledDroneAssetId("bundled-drone-mini-pro-v6"), true);
  assert.equal(isBundledDroneAssetId("drone-glb-custom-1"), false);
  assert.equal(bundledDroneAssetById("bundled-drone-matrice-4-series")?.droneId, "matrice-4e");
  assert.equal(bundledDroneAssetForDroneId("x500-livox"), undefined);
  assert.ok(FALLBACK_FPV_DRONE_URL.includes("mission-fpv-drone.glb"));
});

test("resolveDroneProfileThumbnail resolves real thumbnails for the 4 bundled drones and respects overrides/reverts", () => {
  const seeds = seedDroneProfiles();

  const expectedThumbFiles = [
    ["mini-pro-v6", "Mini-Pro", "mini-pro-v6-thumb-isolated.png"],
    ["matrice-4e", "DJI Matrice 4 Series", "dji-matrice-4-series-thumb-isolated.png"],
    ["dji-air-2s", "DJI Air 2S", "dji-air-2s-thumb-isolated.png"],
    ["dji-matrice-t300", "DJI Matrice T300", "dji-matrice-t300-thumb-isolated.png"],
  ];

  for (const [id, name, thumbFile] of expectedThumbFiles) {
    const seeded = seeds.find((item) => item.id === id);
    assert.ok(seeded, `expected seed for ${id}`);
    const resolved = resolveDroneProfileThumbnail(seeded);
    assert.ok(
      resolved && resolved.includes(thumbFile),
      `expected ${id} thumbnail to include ${thumbFile}, got ${resolved}`,
    );

    // Fallback when appearanceGlbAssetId is absent (match by id or exact display name)
    const withoutAssetIdById = resolveDroneProfileThumbnail({
      id,
      name: "Custom Alias",
      appearanceMode: "imported-glb",
    });
    assert.ok(withoutAssetIdById && withoutAssetIdById.includes(thumbFile));

    const withoutAssetIdByName = resolveDroneProfileThumbnail({
      id: "legacy-id",
      name,
      appearanceMode: undefined,
    });
    assert.ok(withoutAssetIdByName && withoutAssetIdByName.includes(thumbFile));

    // Custom appearanceGlbThumbnailDataUrl overrides bundled thumbnail
    const customThumb = "data:image/webp;base64,CUSTOMTHUMB";
    assert.equal(
      resolveDroneProfileThumbnail({
        ...seeded,
        appearanceGlbThumbnailDataUrl: customThumb,
      }),
      customThumb,
    );

    // Reverting any bundled drone to generated-8-bit hides bundled & GLB thumbnails (even matrice-4e's seed thumbnailDataUrl)
    assert.equal(
      resolveDroneProfileThumbnail({
        ...seeded,
        appearanceMode: "generated-8-bit",
        appearanceGlbThumbnailDataUrl: customThumb,
      }),
      undefined,
    );
  }

  // Non-bundled procedural profiles stay undefined unless customized
  for (const proceduralId of ["x500-livox", "tiny-whoop", "mavic-3-enterprise"]) {
    const profile = seeds.find((item) => item.id === proceduralId);
    assert.ok(profile, `expected seed for ${proceduralId}`);
    assert.equal(resolveDroneProfileThumbnail(profile), undefined);
  }

  // Custom non-bundled profile in generated-8-bit preserves its own thumbnailDataUrl
  const customGenerated = {
    ...newDroneProfile("custom-gen", "tuan-workspace"),
    name: "Custom Procedural Drone",
    appearanceMode: "generated-8-bit",
    thumbnailDataUrl: "data:image/png;base64,LEGACY",
  };
  assert.equal(resolveDroneProfileThumbnail(customGenerated), "data:image/png;base64,LEGACY");
});

test("drone-store seeds the 4 real GLBs and leaves other catalog drones without GLB overrides", () => {
  const seeds = seedDroneProfiles();
  for (const [droneId, assetId, fileName] of [
    ["mini-pro-v6", "bundled-drone-mini-pro-v6", "mini-pro-v6.glb"],
    ["matrice-4e", "bundled-drone-matrice-4-series", "dji-matrice-4-series.glb"],
    ["dji-air-2s", "bundled-drone-dji-air-2s", "dji-air-2s.glb"],
    ["dji-matrice-t300", "bundled-drone-dji-matrice-t300", "dji-matrice-t300.glb"],
  ]) {
    const profile = seeds.find((item) => item.id === droneId);
    assert.ok(profile, `expected seed for ${droneId}`);
    assert.equal(profile.appearanceMode, "imported-glb");
    assert.equal(profile.appearanceGlbAssetId, assetId);
    assert.equal(profile.appearanceGlbFileName, fileName);
    assert.equal(profile.appearanceGlbRotationDegrees, 0);
  }

  for (const otherId of ["x500-livox", "tiny-whoop", "mavic-3-enterprise"]) {
    const profile = seeds.find((item) => item.id === otherId);
    assert.ok(profile, `expected seed for ${otherId}`);
    assert.equal(profile.appearanceGlbAssetId, undefined);
  }
});

test("drone-store backfills uncustomized legacy seed records and preserves explicit user overrides", () => {
  const legacySeedRecords = seedDroneProfiles().map((profile) => {
    const copy = { ...profile };
    if (copy.id === "mini-pro-v6") {
      delete copy.appearanceMode;
      delete copy.appearanceGlbAssetId;
      delete copy.appearanceGlbFileName;
      delete copy.appearanceGlbRotationDegrees;
    }
    if (copy.id === "matrice-4e") {
      copy.appearanceMode = "generated-8-bit";
      delete copy.appearanceGlbAssetId;
    }
    if (copy.id === "dji-air-2s") {
      copy.appearanceMode = "imported-glb";
      copy.appearanceGlbAssetId = "drone-glb-custom-air2s";
      copy.appearanceGlbFileName = "custom-air2s.glb";
      copy.appearanceGlbRotationDegrees = 90;
    }
    return copy;
  });

  withLocalStorage([[DRONE_DB_KEY, JSON.stringify({ version: DRONE_DB_VERSION, profiles: legacySeedRecords })]], () => {
    const loaded = loadDroneProfiles();

    const miniPro = loaded.find((item) => item.id === "mini-pro-v6");
    assert.equal(miniPro?.appearanceMode, "imported-glb");
    assert.equal(miniPro?.appearanceGlbAssetId, "bundled-drone-mini-pro-v6");
    assert.equal(miniPro?.appearanceGlbFileName, "mini-pro-v6.glb");
    assert.equal(miniPro?.appearanceGlbRotationDegrees, 0);

    const matrice4 = loaded.find((item) => item.id === "matrice-4e");
    assert.equal(matrice4?.appearanceMode, "generated-8-bit");
    assert.equal(matrice4?.appearanceGlbAssetId, undefined);

    const air2s = loaded.find((item) => item.id === "dji-air-2s");
    assert.equal(air2s?.appearanceMode, "imported-glb");
    assert.equal(air2s?.appearanceGlbAssetId, "drone-glb-custom-air2s");
    assert.equal(air2s?.appearanceGlbRotationDegrees, 90);
  });
});

test("drone-store rejects profiles with invalid appearanceGlbRotationDegrees or asset IDs", () => {
  const invalidProfile = {
    ...newDroneProfile("invalid-rot", "tuan-workspace"),
    appearanceMode: "imported-glb",
    appearanceGlbAssetId: "drone-glb-1",
    appearanceGlbRotationDegrees: Number.NaN,
  };
  withLocalStorage([[DRONE_DB_KEY, JSON.stringify({ version: DRONE_DB_VERSION, profiles: [invalidProfile] })]], () => {
    const loaded = loadDroneProfiles();
    assert.equal(
      loaded.some((item) => item.id === "invalid-rot"),
      false,
    );
    assert.ok(loaded.some((item) => item.id === "mini-pro-v6"));
  });
});

test("resolveMissionDroneVisual resolves bundled GLBs, custom GLB rotations, FPV fallbacks, and fleet visuals", () => {
  const seeds = seedDroneProfiles().filter((item) => item.workspaceId === "tuan-workspace");

  for (const [id, assetId, fileName] of [
    ["mini-pro-v6", "bundled-drone-mini-pro-v6", "mini-pro-v6.glb"],
    ["matrice-4e", "bundled-drone-matrice-4-series", "dji-matrice-4-series.glb"],
    ["dji-air-2s", "bundled-drone-dji-air-2s", "dji-air-2s.glb"],
    ["dji-matrice-t300", "bundled-drone-dji-matrice-t300", "dji-matrice-t300.glb"],
  ]) {
    const resolved = resolveMissionDroneVisual({ profileId: id, availableDrones: seeds });
    assert.equal(resolved.key, `${assetId}:0`);
    assert.ok(resolved.url?.includes(fileName));
    assert.equal(resolved.scale, 1);
    assert.equal(resolved.headingOffsetRad, 0);
    assert.equal(resolved.autoNormalizeCustomScale, false);
  }

  // Legacy label match when droneId is omitted
  const byLegacyLabel = resolveMissionDroneVisual({ label: "Mini Pro V6", availableDrones: seeds });
  assert.equal(byLegacyLabel.key, "bundled-drone-mini-pro-v6:0");

  // Fallback FPV for x500-livox, tiny-whoop, unknown drone, and generated-8-bit override
  assert.deepEqual(
    resolveMissionDroneVisual({ profileId: "x500-livox", availableDrones: seeds }),
    FALLBACK_FPV_VISUAL_SPEC,
  );
  assert.deepEqual(
    resolveMissionDroneVisual({ profileId: "tiny-whoop", availableDrones: seeds }),
    FALLBACK_FPV_VISUAL_SPEC,
  );
  assert.deepEqual(
    resolveMissionDroneVisual({ profileId: "unknown-drone", availableDrones: seeds }),
    FALLBACK_FPV_VISUAL_SPEC,
  );

  const generatedOverride = seeds.map((item) =>
    item.id === "mini-pro-v6" ? { ...item, appearanceMode: "generated-8-bit" } : item,
  );
  assert.deepEqual(
    resolveMissionDroneVisual({ profileId: "mini-pro-v6", availableDrones: generatedOverride }),
    FALLBACK_FPV_VISUAL_SPEC,
  );

  // Custom IndexedDB GLB with 90° rotation override
  const customDrones = [
    ...seeds,
    {
      ...newDroneProfile("custom-1", "tuan-workspace"),
      name: "Custom Survey Rig",
      appearanceMode: "imported-glb",
      appearanceGlbAssetId: "drone-glb-custom-1",
      appearanceGlbRotationDegrees: 90,
    },
  ];
  const customResolved = resolveMissionDroneVisual({ profileId: "custom-1", availableDrones: customDrones });
  assert.equal(customResolved.key, "drone-glb-custom-1:90");
  assert.equal(customResolved.assetId, "drone-glb-custom-1");
  assert.equal(typeof customResolved.loadBlob, "function");
  assert.equal(customResolved.scale, 1);
  assert.ok(Math.abs(customResolved.headingOffsetRad - -Math.PI / 2) < 1e-9);
  assert.equal(customResolved.autoNormalizeCustomScale, true);

  // Multi-drone fleet resolution
  const fleetResolved = resolveMissionDroneVisuals(
    {
      droneId: "matrice-4e",
      vehicle: "DJI Matrice 4 Series",
      drones: [
        { id: "d1", profileId: "matrice-4e", name: "DJI Matrice 4 Series", airframe: "multirotor", colorToken: "blue" },
        {
          id: "d2",
          profileId: "x500-livox",
          name: "Drone x500 Livox Mid 360",
          airframe: "multirotor",
          colorToken: "orange",
        },
        { id: "d3", profileId: "custom-1", name: "Custom Survey Rig", airframe: "multirotor", colorToken: "green" },
      ],
    },
    customDrones,
  );
  assert.equal(fleetResolved.primaryDroneVisual.key, "bundled-drone-matrice-4-series:0");
  assert.equal(fleetResolved.fleetDroneVisuals.d2.key, "fpv");
  assert.equal(fleetResolved.fleetDroneVisuals.d3.key, "drone-glb-custom-1:90");
});

test("bundled drone GLBs decode cleanly via Three.js GLTFLoader + MeshoptDecoder with symmetric prop1..prop4 pivots", async () => {
  const prevSelf = Object.getOwnPropertyDescriptor(global, "self");
  const prevBitmap = Object.getOwnPropertyDescriptor(global, "createImageBitmap");
  Object.defineProperty(global, "self", { configurable: true, value: global });
  Object.defineProperty(global, "createImageBitmap", {
    configurable: true,
    value: async () => ({ width: 1, height: 1, close() {} }),
  });
  try {
    const [THREE, { GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import("three"),
      import("three/examples/jsm/loaders/GLTFLoader.js"),
      import("three/examples/jsm/libs/meshopt_decoder.module.js"),
    ]);
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const modelsDir = path.resolve(__dirname, "../src/assets/drones/models");

    for (const asset of BUNDLED_DRONE_ASSETS) {
      const filePath = path.join(modelsDir, asset.fileName);
      const buf = fs.readFileSync(filePath);
      assert.ok(buf.byteLength >= 500_000 && buf.byteLength <= 3_600_000, `${asset.fileName} size ${buf.byteLength}`);
      const jsonLen = buf.readUInt32LE(12);
      const gltfJson = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
      assert.ok(
        Array.isArray(gltfJson.extensionsRequired) && gltfJson.extensionsRequired.includes("EXT_meshopt_compression"),
        `${asset.fileName} should use EXT_meshopt_compression`,
      );

      const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
      const root = gltf.scene ?? gltf.scenes[0];
      assert.ok(root, `${asset.fileName} missing scene`);
      root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(root);
      const size = bounds.getSize(new THREE.Vector3());
      assert.ok(size.x >= 0.3 && size.x <= 1.5, `${asset.fileName} X bounds ${size.x}`);
      assert.ok(size.z >= 0.3 && size.z <= 1.5, `${asset.fileName} Z bounds ${size.z}`);

      const propNodes = ["prop1", "prop2", "prop3", "prop4"].map((name) => root.getObjectByName(name));
      assert.ok(propNodes.every(Boolean), `${asset.fileName} missing prop1..prop4`);
      const baselineRotations = propNodes.map((node) => node.quaternion.clone());
      const spunYRanges = propNodes.map((node, index) => {
        const yVals = [];
        for (const deg of [0, 90, 180, 270]) {
          node.quaternion.copy(baselineRotations[index]);
          node.rotateY((deg * Math.PI) / 180);
          node.updateMatrixWorld(true);
          const pBox = new THREE.Box3().setFromObject(node);
          yVals.push(pBox.min.y, pBox.max.y);
        }
        return Math.max(...yVals) - Math.min(...yVals);
      });
      assert.ok(
        spunYRanges.every((span) => span < 0.08),
        `${asset.fileName} prop vertical span too large while spinning: ${spunYRanges.join(", ")}`,
      );
    }
  } finally {
    if (prevSelf) Object.defineProperty(global, "self", prevSelf);
    else delete global.self;
    if (prevBitmap) Object.defineProperty(global, "createImageBitmap", prevBitmap);
    else delete global.createImageBitmap;
  }
});
