const test = require("node:test");
const assert = require("node:assert/strict");
const {
  missionStudioRouteKey,
  missionStudioRoutePath,
  parseMissionStudioRoute,
} = require("../src/features/library/router.ts");

test("Drone create, edit, and detail routes parse and format consistently", () => {
  assert.deepEqual(parseMissionStudioRoute("/drones/new"), {
    kind: "library",
    section: "drones",
    droneEditor: { mode: "create" },
  });
  assert.deepEqual(parseMissionStudioRoute("/drones/drone%2Fid/edit"), {
    kind: "library",
    section: "drones",
    droneEditor: { mode: "edit", droneId: "drone/id" },
  });

  const detail = parseMissionStudioRoute("/drones/drone%2Fid");
  assert.deepEqual(detail, {
    kind: "library",
    section: "drones",
    droneEditor: { mode: "detail", droneId: "drone/id" },
  });
  assert.equal(missionStudioRoutePath(detail), "/drones/drone%2Fid");
  assert.equal(missionStudioRouteKey(detail), "library.drones.detail");
});

test("workspace Drone detail routes retain the Workspace slug", () => {
  const route = parseMissionStudioRoute("/workspaces/survey-operations/drones/shared-drone");
  assert.deepEqual(route, {
    kind: "library",
    section: "drones",
    workspaceSlug: "survey-operations",
    droneEditor: { mode: "detail", droneId: "shared-drone" },
  });
  assert.equal(missionStudioRoutePath(route), "/workspaces/survey-operations/drones/shared-drone");
  assert.equal(missionStudioRouteKey(route), "library.drones.detail");
});
