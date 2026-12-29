const test = require("node:test");
const assert = require("node:assert/strict");
const registry = require("../src/features/library/workspace/workspace-data.ts");
const members = require("../src/features/library/workspace/workspace-members.ts");
const store = require("../src/features/library/database/store.ts");
const refs = require("../src/features/library/workspace/resource-mission-references.ts");
const {
  resolveMapDataDatasetSelection,
} = require("../src/features/library/create-wizard/map-data-dataset-selection.ts");

function installStorage(t, shouldFail = false) {
  const values = new Map();
  const prior = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      if (shouldFail) throw new Error("storage unavailable");
      values.set(key, String(value));
    },
    removeItem: (key) => values.delete(key),
  };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: localStorage,
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage },
  });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "localStorage", prior);
    else delete globalThis.localStorage;
    if (priorWindow) Object.defineProperty(globalThis, "window", priorWindow);
    else delete globalThis.window;
  });
  return values;
}

test("workspace creation trims names, makes slugs unique, and persists active selection", (t) => {
  const before = registry.WORKSPACES.slice();
  const storage = installStorage(t);
  t.after(() => registry.WORKSPACES.splice(0, registry.WORKSPACES.length, ...before));
  const first = registry.createWorkspace("  Field Ops  ");
  const second = registry.createWorkspace("Field Ops");
  registry.saveActiveWorkspaceId(second.id);
  assert.equal(first.name, "Field Ops");
  assert.equal(first.slug, "field-ops");
  assert.equal(second.slug, "field-ops-2");
  assert.equal(first.role, "Admin");
  assert.equal(first.plan, "Community");
  assert.equal(first.worlds[0].id, "blank-space");
  assert.equal(registry.readActiveWorkspaceId(), second.id);
  assert.ok(storage.has(registry.WORKSPACES_STORAGE_KEY));
  assert.throws(() => registry.createWorkspace("  "), /Enter a workspace name/);
});

test("workspace rename requires Admin and leaves state unchanged after rejected writes", (t) => {
  const before = registry.WORKSPACES.slice();
  installStorage(t);
  t.after(() => registry.WORKSPACES.splice(0, registry.WORKSPACES.length, ...before));
  const workspace = registry.createWorkspace("Rename target");
  assert.throws(() => registry.updateWorkspaceName(workspace.id, "Blocked", "Member"), /Only workspace admins/);
  assert.throws(() => registry.updateWorkspaceName(workspace.id, "  ", "Admin"), /Enter a workspace name/);
  assert.equal(registry.updateWorkspaceName(workspace.id, "Renamed", "Admin").name, "Renamed");
  assert.equal(registry.getWorkspace(workspace.id).name, "Renamed");
});

test("workspace member writes enforce role and protected-owner rules and fail atomically", (t) => {
  const storage = installStorage(t);
  const owner = {
    id: "owner",
    name: "Owner",
    email: "owner@example.test",
    role: "Owner",
    status: "Active",
    joinedAt: null,
    isCurrentUser: true,
  };
  const member = {
    id: "member",
    name: "Member",
    email: "member@example.test",
    role: "Member",
    status: "Active",
    joinedAt: null,
  };
  const initial = [owner, member];
  assert.throws(
    () => members.addWorkspaceMember("ws-a", "Member", initial, { ...member, id: "other" }),
    /Only workspace admins/,
  );
  assert.throws(
    () => members.addWorkspaceMember("ws-a", "Admin", initial, { ...member, id: "other" }),
    /already a workspace member/,
  );
  assert.throws(() => members.removeWorkspaceMember("ws-a", "Admin", initial, "owner"), /owner cannot be removed/);
  const next = members.addWorkspaceMember("ws-a", "Admin", initial, {
    id: "new",
    name: "New Member",
    email: "new@example.test",
    role: "Member",
    status: "Pending",
    joinedAt: null,
  });
  assert.equal(next.length, 3);
  assert.ok(storage.size > 0);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: globalThis.localStorage },
  });
  assert.throws(
    () => members.removeWorkspaceMember("ws-a", "Admin", initial, "member"),
    /Member changes could not be saved/,
  );
  assert.deepEqual(initial, [owner, member]);
});

test("mission snapshot save updates the matching record, clone identity, and storage failure result", (t) => {
  const storage = installStorage(t);
  const mission = {
    id: "mission-a",
    name: "Old name",
    updatedAt: "2026-01-01T00:00:00.000Z",
    starred: false,
    shared: false,
    viewOnly: false,
    missionData: JSON.stringify({ id: "mission-a", name: "Old name" }),
  };
  const sibling = { ...mission, id: "mission-b", name: "Sibling", missionData: undefined };
  assert.equal(
    store.saveProjects([{ id: "project-a", name: "Project A", workspaceId: "ws-a", missions: [mission, sibling] }]),
    true,
  );
  assert.equal(
    store.saveMissionSnapshot("mission-a", '{"id":"mission-a","name":"New name"}', {
      name: "New name",
      world: "Blank space",
      worldType: "2D",
      vehicle: "Drone",
      droneId: "drone-a",
    }),
    true,
  );
  const loaded = store.loadProjects();
  assert.equal(store.findMissionRecord(loaded, "mission-a").mission.name, "New name");
  assert.equal(store.findMissionRecord(loaded, "mission-a").mission.droneId, "drone-a");
  assert.equal(store.findMissionRecord(loaded, "mission-b").mission.name, "Sibling");
  assert.equal(store.saveMissionSnapshot("missing", "{}", { name: "x" }), false);
  const clone = JSON.parse(store.cloneMissionSnapshotIdentity(mission.missionData, "copy-id", "Old name (copy)"));
  assert.deepEqual([clone.id, clone.name], ["copy-id", "Old name (copy)"]);
  assert.ok(storage.has(store.DB_KEY));
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
    },
  });
  assert.equal(store.saveProjects([{ id: "project-a", name: "Project A", missions: [] }]), false);
});

test("AI model references and map dataset selection are Workspace-scoped and reject unsupported data", () => {
  const projects = [
    {
      id: "a",
      name: "A",
      workspaceId: "ws-a",
      missions: [{ id: "m", name: "Mission", missionData: '{"aiWorkflows":[{"modelId":"model-a"}]}' }],
    },
    {
      id: "b",
      name: "B",
      workspaceId: "ws-b",
      missions: [{ id: "other", name: "Other", missionData: '{"aiWorkflows":[{"modelId":"model-a"}]}' }],
    },
  ];
  assert.deepEqual(refs.findAIModelMissionReferences(projects, { id: "model-a" }, "ws-a"), [
    { project: "A", mission: "Mission" },
  ]);
  const parseScene = (content) => {
    const value = JSON.parse(content);
    return value.features ? { id: value.id } : null;
  };
  const parseTerrain = (content, name) => (JSON.parse(content).terrain ? { sourceFileName: name } : null);
  const selected = resolveMapDataDatasetSelection(
    [
      { id: "map", name: "map.json", type: "scene", content: '{"features":true,"id":"map-layer"}' },
      { id: "terrain", name: "terrain.json", type: "boundary", content: '{"terrain":true}' },
    ],
    parseScene,
    parseTerrain,
    null,
  );
  assert.equal(selected.layer.id, "map-layer");
  assert.equal(selected.terrain.sourceFileName, "terrain.json");
  assert.equal(selected.datasetTerrain.sourceFileName, "terrain.json");
  assert.equal(selected.sceneTerrain, null);
  assert.throws(
    () => resolveMapDataDatasetSelection([], parseScene, parseTerrain, null),
    /no supported map feature layer/,
  );
});
