const test = require("node:test");
const assert = require("node:assert/strict");
const { getWorldCardActions } = require("../src/features/library/worlds/world-card-actions.ts");
const { findWorldMissionReferences } = require("../src/features/library/workspace/resource-mission-references.ts");
const { canManageAIModel } = require("../src/features/library/workspace/use-ai-model-access.ts");
const { getMissionDroneLand, clearMissionDroneLand } = require("../src/domain/mission-fleet.ts");

test("World action availability follows sharing, reconstruction and sync state", () => {
  const enabled = (flags) =>
    getWorldCardActions({ world: {}, ...flags })
      .filter((x) => !x.disabled)
      .map((x) => x.id);
  assert.deepEqual(enabled({}), ["open", "edit", "sync", "export", "delete"]);
  assert.deepEqual(enabled({ world: { syncStatus: "synced" } }), ["open", "edit", "share", "export", "delete"]);
  assert.deepEqual(enabled({ world: { syncStatus: "synced", sharedToWorkspace: true } }), [
    "open",
    "edit",
    "export",
    "delete",
  ]);
  assert.deepEqual(enabled({ processing: true }), ["progress", "cancel"]);
  assert.deepEqual(enabled({ failed: true }), ["progress", "retry", "cancel"]);
  assert.deepEqual(enabled({ shared: true, failed: true }), ["progress", "export"]);
  assert.deepEqual(enabled({ shared: true, processing: true }), ["progress", "export"]);
  assert.deepEqual(enabled({ shared: true }), ["open", "export"]);
});
test("World references prefer direct IDs then snapshot IDs before legacy names within one Workspace", () => {
  const missions = [
    { name: "direct", worldId: "w", missionData: '{"worldId":"other"}' },
    { name: "wrong", worldId: "other", world: "World", missionData: '{"worldId":"w"}' },
    { name: "snapshot", missionData: '{"worldId":"w"}' },
    { name: "legacy", world: "World", missionData: "{" },
    { name: "stale", world: "World", missionData: '{"worldId":"other"}' },
  ];
  const projects = ["a", "b"].map((workspaceId) => ({ workspaceId, name: workspaceId, missions }));
  assert.deepEqual(
    findWorldMissionReferences(projects, { id: "w", name: "World", workspaceId: "a" }),
    ["direct", "snapshot", "legacy"].map((mission) => ({ project: "a", mission })),
  );
});
test("model management distinguishes catalog origin, shared permission and uploader", () => {
  for (const [origin, uploadedBy, permission, expected] of [
    ["skytrack", "me", true, false],
    ["user-upload", "me", false, true],
    ["workspace", "me", false, false],
    ["workspace", "other", true, false],
    ["workspace", "me", true, true],
    ["workspace", undefined, true, true],
  ])
    assert.equal(canManageAIModel({ origin, uploadedBy }, permission, "me"), expected);
});
test("Land resolution prefers explicit point then individual Home then mission spawn", () => {
  const spawn = { x: 0, y: 0 },
    home = { x: 1, y: 1 },
    land = { x: 2, y: 2 };
  const mission = {
    ...require("../src/domain/mission-model.ts").emptyMission(),
    spawn,
    drones: [{ id: "a", home, land, landElevationM: 7 }, { id: "b" }],
  };
  assert.deepEqual(getMissionDroneLand(mission, "a"), land);
  const next = clearMissionDroneLand(mission, "a");
  assert.deepEqual(getMissionDroneLand(next, "a"), home);
  assert.equal(next.drones[0].landElevationM, undefined);
  assert.deepEqual(getMissionDroneLand(next, "b"), spawn);
});
