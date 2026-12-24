const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const { actionDropWaypointId } = require("../src/features/design/sequence/sequence-drag.ts");

// Execute the real command without mounting unrelated Studio UI. Callback
// memoization is immaterial here; mission commits remain real observable output.
const originalLoad = Module._load;
Module._load = function (request, ...args) {
  if (request === "react") return { ...originalLoad.call(this, request, ...args), useCallback: (callback) => callback };
  return originalLoad.call(this, request, ...args);
};
const { useMissionWaypointCommands } = require("../src/features/studio/use-mission-waypoint-commands.ts");
Module._load = originalLoad;

function fixture(generated = false) {
  const capture = { id: "capture", kind: "photo", label: "Photo capture" };
  const waypoints = ["w1", "w2", "w3"].map((id, index) => ({
    id,
    seq: index + 1,
    routeId: "r1",
    x: index,
    y: 0,
    z: 12,
    ...(generated ? { generatedByArea: "area1" } : {}),
    actions: index === 1 ? [capture] : [],
  }));
  waypoints[0].actions.push({ id: "gimbal", kind: "gimbal-angle", label: "Gimbal angle" });
  const mission = { routes: [{ id: "r1" }], waypoints };
  const commits = [];
  const commands = useMissionWaypointCommands({
    mission,
    commit: (next) => commits.push(next),
    setSelection() {},
    say() {},
    detourNote: () => "",
  });
  return { mission, commits, commands, ids: waypoints.map((waypoint) => waypoint.id) };
}

for (const generated of [false, true]) {
  test(`${generated ? "Area" : "Route"}: before WP2 moves capture after WP1, preserving existing actions`, () => {
    const { mission, commits, commands, ids } = fixture(generated);
    const target = actionDropWaypointId(ids, "w2", "before");
    commands.onMoveAction("w2", "capture", target);
    assert.equal(commits.length, 1);
    assert.deepEqual(
      commits[0].waypoints[0].actions.map((action) => action.id),
      ["gimbal", "capture"],
    );
    assert.deepEqual(commits[0].waypoints[1].actions, []);
    assert.deepEqual(
      commits[0].waypoints.map((waypoint) => waypoint.id),
      ids,
    );
    assert.equal(mission.waypoints[1].actions[0].id, "capture", "input mission remains immutable");
  });
}

test("after WP2 retains its existing action without a commit", () => {
  const { commits, commands, ids } = fixture();
  commands.onMoveAction("w2", "capture", actionDropWaypointId(ids, "w2", "after"));
  assert.equal(commits.length, 0);
});

test("before first stays on first; absent targets and other sequences never provide a neighbor", () => {
  assert.equal(actionDropWaypointId(["w1", "w2"], "w1", "before"), "w1");
  assert.equal(actionDropWaypointId(["area-w1", "area-w2"], "area-w2", "before"), "area-w1");
  assert.equal(actionDropWaypointId(["area-w1"], "w2", "before"), null);
  assert.equal(actionDropWaypointId([], "w1", "before"), null);
});

test("action-to-action insertion preserves ordering and self-drop is a no-op", () => {
  const { commands, commits } = fixture();
  commands.onMoveAction("w2", "capture", "w1", "gimbal", "before");
  assert.deepEqual(
    commits[0].waypoints[0].actions.map((action) => action.id),
    ["capture", "gimbal"],
  );
  commands.onMoveAction("w2", "capture", "w2", "capture", "before");
  assert.equal(commits.length, 1);
});

test("command rejects cross-route and missing targets without losing the source action", () => {
  const { mission, commits, commands } = fixture();
  mission.waypoints[2].routeId = "r2";
  commands.onMoveAction("w2", "capture", "w3");
  commands.onMoveAction("w2", "capture", "missing");
  assert.equal(commits.length, 0);
  assert.equal(mission.waypoints[1].actions[0].id, "capture");
});
