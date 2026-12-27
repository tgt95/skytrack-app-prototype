const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const test = require("node:test");
const {
  DRONE_DB_KEY,
  DRONE_DB_VERSION,
  loadDroneProfiles,
  newDroneProfile,
} = require("../src/features/library/database/drone-store.ts");
const { useWorkspaceResources } = require("../src/features/library/workspace/use-workspace-resources.ts");
const {
  createLibraryResourceEditorActions,
} = require("../src/features/library/workspace/use-library-resource-editors.ts");
const { isDroneEditorForProfile } = require("../src/features/library/workspace/use-drone-profile-route.ts");

const DRONE_ID = "same-drone-id";
const KEY_A = { id: DRONE_ID, workspaceId: "workspace-a" };

function profile(workspaceId, name, ownerName = "Alex") {
  return { ...newDroneProfile(DRONE_ID, workspaceId), id: DRONE_ID, workspaceId, name, ownerName };
}

function withWorkspaceResources({ profiles, workspaceId, projects = [], failWrites = false, run }) {
  const values = new Map([[DRONE_DB_KEY, JSON.stringify({ version: DRONE_DB_VERSION, profiles })]]);
  const previous = Object.getOwnPropertyDescriptor(global, "localStorage");
  Object.defineProperty(global, "localStorage", {
    configurable: true,
    value: {
      getItem(key) {
        return values.get(key) ?? null;
      },
      setItem(key, value) {
        if (failWrites) throw new Error("synthetic storage failure");
        values.set(key, String(value));
      },
      removeItem(key) {
        values.delete(key);
      },
    },
  });
  try {
    let resources;
    function Probe() {
      resources = useWorkspaceResources({
        workspaceId,
        workspaceName: workspaceId,
        projects,
        deleteDroneId: KEY_A,
        deleteWorldId: null,
        deleteModelId: null,
        currentUserName: "Alex",
        createId: (prefix) => `${prefix}-identity-test`,
        onAnnounce: () => undefined,
      });
      return React.createElement("span");
    }
    renderToStaticMarkup(React.createElement(Probe));
    const value = run(resources);
    return {
      value,
      reloaded: loadDroneProfiles(),
      getStored() {
        return JSON.parse(values.get(DRONE_DB_KEY)).profiles;
      },
    };
  } finally {
    if (previous) Object.defineProperty(global, "localStorage", previous);
    else delete global.localStorage;
  }
}

function projectWithDroneReference() {
  return [
    {
      workspaceId: "workspace-a",
      name: "Alpha project",
      missions: [{ name: "Alpha mission", droneId: DRONE_ID, missionData: "" }],
    },
  ];
}

function deleteActions(resources, key, onCleared = () => undefined) {
  return createLibraryResourceEditorActions({
    droneEditor: null,
    worldEditor: null,
    deleteDroneId: key,
    deleteWorldId: null,
    deleteModelId: null,
    deleteDroneReferences: resources.deleteDroneReferences,
    deleteWorldReferences: [],
    modelToDelete: null,
    persistDroneProfile: resources.saveDroneProfile,
    removeDroneProfile: resources.deleteDroneProfile,
    persistWorldProfile: () => true,
    removeWorldProfile: () => true,
    persistAIModel: () => true,
    removeAIModel: () => true,
    closeDroneEditor: () => undefined,
    closeWorldEditor: () => undefined,
    clearDeleteDroneId: onCleared,
    clearDeleteWorldId: () => undefined,
    clearDeleteModelId: () => undefined,
    onAIModelImported: () => undefined,
  });
}

for (const profiles of [
  [profile("workspace-a", "Alpha"), profile("workspace-b", "Beta")],
  [profile("workspace-b", "Beta"), profile("workspace-a", "Alpha")],
]) {
  const order = profiles[0].workspaceId === "workspace-a" ? "A then B" : "B then A";

  test(`Drone warning and delete guard select Workspace A by composite key (${order})`, () => {
    let cleared = 0;
    const result = withWorkspaceResources({
      profiles,
      workspaceId: "workspace-a",
      projects: projectWithDroneReference(),
      run(resources) {
        assert.equal(resources.droneToDelete.workspaceId, "workspace-a");
        assert.deepEqual(resources.deleteDroneReferences, [{ project: "Alpha project", mission: "Alpha mission" }]);
        deleteActions(resources, KEY_A, () => cleared++).deleteDrone();
        assert.equal(resources.deleteDroneProfile(KEY_A), false);
        return resources.droneToDelete.name;
      },
    });
    assert.equal(result.value, "Alpha");
    assert.equal(cleared, 0, "blocked reference keeps delete dialog open");
    assert.deepEqual(
      result.getStored().map(({ workspaceId, name }) => [workspaceId, name]),
      profiles.map(({ workspaceId, name }) => [workspaceId, name]),
    );
  });

  test(`Drone edit updates only matching Workspace and survives store reload (${order})`, () => {
    const result = withWorkspaceResources({
      profiles,
      workspaceId: "workspace-a",
      run(resources) {
        const alpha = resources.workspaceDrones.find((item) => item.workspaceId === "workspace-a");
        assert.equal(resources.saveDroneProfile({ ...alpha, name: "Edited Alpha", ownerName: "Other" }, "edit"), true);
        return true;
      },
    });
    assert.equal(result.value, true);
    assert.deepEqual(
      result.reloaded
        .filter(({ id }) => id === DRONE_ID)
        .map(({ workspaceId, name, ownerName }) => [workspaceId, name, ownerName]),
      profiles.map(({ workspaceId, name }) => [
        workspaceId,
        workspaceId === "workspace-a" ? "Edited Alpha" : name,
        "Alex",
      ]),
    );
  });

  test(`permitted Drone delete removes only matching Workspace (${order})`, () => {
    const result = withWorkspaceResources({
      profiles,
      workspaceId: "workspace-a",
      run(resources) {
        assert.equal(resources.deleteDroneProfile(KEY_A), true);
        return true;
      },
    });
    assert.equal(result.value, true);
    assert.deepEqual(
      result.reloaded.filter(({ id }) => id === DRONE_ID).map(({ workspaceId, id }) => [workspaceId, id]),
      [["workspace-b", DRONE_ID]],
    );
  });
}

test("Duplicate Workspace Drone IDs stay isolated through selection and mutation", () => {
  for (const profiles of [
    [profile("workspace-a", "Alpha"), profile("workspace-b", "Beta")],
    [profile("workspace-b", "Beta"), profile("workspace-a", "Alpha")],
  ]) {
    const edited = withWorkspaceResources({
      profiles,
      workspaceId: "workspace-a",
      projects: projectWithDroneReference(),
      run(resources) {
        assert.equal(resources.droneToDelete.workspaceId, "workspace-a");
        assert.equal(resources.deleteDroneReferences.length, 1);
        const alpha = resources.workspaceDrones.find((item) => item.workspaceId === "workspace-a");
        assert.equal(resources.saveDroneProfile({ ...alpha, name: "Edited Alpha" }, "edit"), true);
        assert.deepEqual(resources.deleteDroneReferences, [{ project: "Alpha project", mission: "Alpha mission" }]);
      },
    });
    assert.deepEqual(
      edited
        .getStored()
        .filter(({ id }) => id === DRONE_ID)
        .map(({ workspaceId, name }) => [workspaceId, name]),
      profiles.map(({ workspaceId, name }) => [workspaceId, workspaceId === "workspace-a" ? "Edited Alpha" : name]),
    );

    const deleted = withWorkspaceResources({
      profiles,
      workspaceId: "workspace-a",
      run(resources) {
        assert.equal(resources.deleteDroneProfile(KEY_A), true);
      },
    });
    assert.deepEqual(
      deleted.reloaded.filter(({ id }) => id === DRONE_ID).map(({ workspaceId, name }) => [workspaceId, name]),
      [["workspace-b", "Beta"]],
    );
  }
});

test("stale Workspace A edit/delete contexts fail closed while Workspace B is active", () => {
  let cleared = 0;
  const profiles = [profile("workspace-a", "Alpha"), profile("workspace-b", "Beta")];
  const result = withWorkspaceResources({
    profiles,
    workspaceId: "workspace-b",
    run(resources) {
      assert.equal(resources.droneToDelete, null);
      assert.deepEqual(resources.deleteDroneReferences, []);
      assert.equal(resources.saveDroneProfile(profiles[0], "edit"), false);
      deleteActions(resources, KEY_A, () => cleared++).deleteDrone();
      assert.equal(resources.deleteDroneProfile(KEY_A), false);
      return true;
    },
  });
  assert.equal(result.value, true);
  assert.equal(cleared, 0);
  assert.deepEqual(
    result.getStored().map(({ workspaceId, name }) => [workspaceId, name]),
    [
      ["workspace-a", "Alpha"],
      ["workspace-b", "Beta"],
    ],
  );
});

test("Drone delete callback rejects a profile different from pending composite key", () => {
  const unrelated = profile("workspace-a", "Unrelated");
  unrelated.id = "other-drone-id";
  const profiles = [profile("workspace-a", "Alpha"), unrelated, profile("workspace-b", "Beta")];
  const result = withWorkspaceResources({
    profiles,
    workspaceId: "workspace-a",
    run(resources) {
      assert.equal(resources.deleteDroneProfile({ id: unrelated.id, workspaceId: unrelated.workspaceId }), false);
      return true;
    },
  });
  assert.equal(result.value, true);
  assert.deepEqual(
    result.getStored().map(({ id, workspaceId }) => [id, workspaceId]),
    [
      [DRONE_ID, "workspace-a"],
      ["other-drone-id", "workspace-a"],
      [DRONE_ID, "workspace-b"],
    ],
  );
});

test("Drone editor context resets when same ID resolves in another Workspace", () => {
  const alpha = profile("workspace-a", "Alpha");
  const beta = profile("workspace-b", "Beta");
  assert.equal(isDroneEditorForProfile({ mode: "edit", profile: alpha }, beta), false);
  assert.equal(isDroneEditorForProfile({ mode: "edit", profile: beta }, beta), true);
  assert.equal(isDroneEditorForProfile({ mode: "create", profile: alpha }, beta), false);
});

test("Drone storage failure keeps both Workspace records intact", () => {
  const profiles = [profile("workspace-a", "Alpha"), profile("workspace-b", "Beta")];
  const result = withWorkspaceResources({
    profiles,
    workspaceId: "workspace-a",
    failWrites: true,
    run(resources) {
      assert.equal(resources.saveDroneProfile({ ...profiles[0], name: "Unsaved" }, "edit"), false);
      assert.equal(resources.deleteDroneProfile(KEY_A), false);
      return true;
    },
  });
  assert.equal(result.value, true);
  assert.deepEqual(
    result.getStored().map(({ workspaceId, name }) => [workspaceId, name]),
    [
      ["workspace-a", "Alpha"],
      ["workspace-b", "Beta"],
    ],
  );
});
