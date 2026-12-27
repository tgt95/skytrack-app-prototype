const assert = require("node:assert/strict");
const test = require("node:test");
const { findDroneMissionReferences } = require("../src/features/library/workspace/resource-mission-references.ts");
const { canManageDroneProfile } = require("../src/features/library/workspace/use-drone-profile-access.ts");
const {
  createLibraryResourceEditorActions,
} = require("../src/features/library/workspace/use-library-resource-editors.ts");

const drone = { id: "d1", workspaceId: "a", name: "North", legacyLabels: ["Old", "First"] };
const project = (missions) => ({ workspaceId: "a", name: "P", missions });
const pair = (mission) => ({ project: "P", mission });

test("only the current non-platform owner can manage a Drone", () => {
  assert.equal(canManageDroneProfile({ ownerName: "Alex" }, "Alex"), true);
  assert.equal(canManageDroneProfile({ ownerName: "SkyTrack" }, "SkyTrack"), false);
  assert.equal(canManageDroneProfile({ ownerName: "alex" }, "Alex"), false);
  assert.equal(canManageDroneProfile({}, "Alex"), false);
  assert.equal(canManageDroneProfile({ ownerName: "" }, ""), false);
});

test("Drone lookup preserves local order and duplicates without changing inputs", () => {
  const hit = { name: "M", droneId: "d1" };
  const projects = [
    { ...project([hit]), workspaceId: "b", name: "Foreign" },
    project([hit, hit]),
    { name: "Legacy", missions: [hit] },
    { ...project([hit]), name: "Another" },
  ];
  const before = structuredClone({ projects, drone });
  assert.deepEqual(findDroneMissionReferences(projects, null), []);
  assert.deepEqual(findDroneMissionReferences(projects, drone), [
    pair("M"),
    pair("M"),
    { project: "Another", mission: "M" },
  ]);
  assert.deepEqual(findDroneMissionReferences(projects, { ...drone, workspaceId: "tuan-workspace" }), [
    { project: "Legacy", mission: "M" },
  ]);
  assert.deepEqual({ projects, drone }, before);
});

test("Drone IDs override labels and direct fields override snapshot fields", () => {
  const missionData = JSON.stringify({ droneId: "d1", vehicle: "North" });
  const missions = [
    { name: "snapshot", missionData },
    { name: "conflict", missionData, droneId: "d2", vehicle: "North" },
    { name: "direct", droneId: "d1", vehicle: "Else", missionData: '{"droneId":"d2"}' },
    { name: "stale", vehicle: "North", missionData: '{"droneId":"d2"}' },
    { name: "empty", droneId: "", vehicle: "", missionData },
    { name: "label only", droneId: "", missionData },
  ];
  assert.deepEqual(findDroneMissionReferences([project(missions)], drone), [
    pair("snapshot"),
    pair("direct"),
    pair("label only"),
  ]);
});

test("Drone legacy labels match exactly when no usable ID exists", () => {
  const missions = [
    { name: "old", vehicle: "First" },
    { name: "case", vehicle: "old" },
    { name: "space", vehicle: "Old " },
    { name: "ignored", vehicle: "", missionData: '{"vehicle":"Old"}' },
    { name: "missing", missionData: "{" },
    { name: "malformed", vehicle: "North", missionData: "{" },
    { name: "snapshot alias", missionData: '{"droneId":2,"vehicle":"Old"}' },
    { name: "bad label", missionData: '{"vehicle":["Old"]}' },
  ];
  assert.deepEqual(findDroneMissionReferences([project(missions)], drone), [
    pair("old"),
    pair("malformed"),
    pair("snapshot alias"),
  ]);
});

test("a rejected Drone removal leaves the pending selection intact", () => {
  const calls = [];
  const actions = createLibraryResourceEditorActions({
    deleteDroneId: { id: drone.id, workspaceId: drone.workspaceId },
    deleteDroneReferences: [],
    removeDroneProfile(id) {
      calls.push(id);
      return false;
    },
    clearDeleteDroneId() {
      assert.fail("failed removal closed the dialog");
    },
  });
  actions.deleteDrone();
  assert.deepEqual(calls, [{ id: "d1", workspaceId: "a" }]);
});
