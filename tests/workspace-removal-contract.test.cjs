const test = require("node:test");
const assert = require("node:assert/strict");
const library = "../src/features/library/";
const registry = require(library + "workspace/workspace-data.ts");
const projects = require(library + "database/store.ts");
const profiles = require(library + "database/drone-store.ts");
const resources = require(library + "database/workspace-resources-store.ts");
const worlds = require(library + "database/world-glb-assets.ts");
const maps = require(library + "database/world-map-data-store.ts");
const { deleteWorkspace } = require(library + "workspace/delete-workspace.ts");

function setup(t, mode) {
  const storage = new Map([[projects.DB_KEY, "before"]]);
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
  });
  registry.WORKSPACES.push({ id: "discard" });
  t.after(() => {
    registry.WORKSPACES.pop();
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
  const keep = { workspaceId: "keep" };
  const records = [keep, { workspaceId: "discard", glbAssetId: "world-glb-demo", mapDataAssetId: "map-demo" }];
  const assets = new Set(["world-glb-demo", "map-demo"]);
  const mock = (obj, name, fn) => t.mock.method(obj, name, fn);
  mock(projects, "loadProjects", () => records);
  mock(profiles, "loadDroneProfiles", () => records);
  mock(resources, "loadWorkspaceResources", () => ({ worlds: records, mapDatasets: records, aiModels: records }));
  mock(projects, "saveProjects", (rows) => {
    assert.deepEqual(rows, [keep]);
    storage.set(projects.DB_KEY, "after");
    return true;
  });
  mock(profiles, "saveDroneProfiles", (rows) => {
    assert.deepEqual(rows, [keep]);
    return true;
  });
  mock(resources, "saveWorkspaceResources", (next) => {
    for (const key of ["worlds", "mapDatasets", "aiModels"]) assert.deepEqual(next[key], [keep]);
    return mode === "success";
  });
  for (const [store, type] of [
    [worlds, "WorldGlbAsset"],
    [maps, "MapDataAsset"],
  ]) {
    mock(store, "load" + type, async (id) => ({ id }));
    mock(store, "delete" + type, async (id) => assets.delete(id));
    mock(store, "save" + type, async (asset) => {
      if (mode === "restore-error") throw new Error("restore error");
      assets.add(asset.id);
    });
  }
  const remove = mock(registry, "removeWorkspaceFromRegistry", (id) => id);
  return { storage, assets, remove };
}
test("workspace removal filters scoped records and deletes linked assets before registry removal", async (t) => {
  const { assets, remove } = setup(t, "success");
  assert.equal(await deleteWorkspace("discard"), "discard");
  assert.equal(assets.size, 0);
  assert.equal(remove.mock.callCount(), 1);
});
test("failed workspace persistence restores local records and both asset types", async (t) => {
  const { storage, assets, remove } = setup(t, "save-error");
  await assert.rejects(deleteWorkspace("discard"), /could not be removed/);
  assert.equal(storage.get(projects.DB_KEY), "before");
  assert.deepEqual(assets, new Set(["world-glb-demo", "map-demo"]));
  assert.equal(remove.mock.callCount(), 0);
});
test("workspace recovery failure reports incomplete restoration", async (t) => {
  const { remove } = setup(t, "restore-error");
  await assert.rejects(deleteWorkspace("discard"), /some browser data could not be restored/);
  assert.equal(remove.mock.callCount(), 0);
});
