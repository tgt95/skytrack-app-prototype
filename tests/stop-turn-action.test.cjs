const test = require("node:test");
const assert = require("node:assert/strict");
const { emptyMission, missionFromSnapshot, snapshotOf } = require("../src/domain/mission-model.ts");
const { missionToCode, missionFromCode } = require("../src/domain/mission-serialization.ts");
const { stopTurnDuration } = require("../src/domain/mission-action-time.ts");
function fixture() {
  const mission = emptyMission();
  mission.waypoints = [
    {
      id: "w1",
      seq: 1,
      x: 0,
      y: 0,
      z: 12,
      actions: [{ id: "a", kind: "stop-turn", label: "Stop & Turn", durationS: 3.5 }],
    },
  ];
  return mission;
}
test("Stop & Turn preserves edited seconds through snapshot and code roundtrip", () => {
  const m = fixture();
  assert.equal(missionFromSnapshot(snapshotOf(m)).waypoints[0].actions[0].durationS, 3.5);
  const result = missionFromCode(missionToCode(m), m);
  assert.equal(result.error, null);
  assert.equal(result.mission.waypoints[0].actions[0].durationS, 3.5);
});
test("Stop & Turn duration defaults and bounds are finite and shared", () => {
  assert.equal(stopTurnDuration(undefined), 2);
  assert.equal(stopTurnDuration(NaN), 2);
  assert.equal(stopTurnDuration(Infinity), 2);
  assert.equal(stopTurnDuration(-1), 0.1);
  assert.equal(stopTurnDuration(5000), 3600);
  const m = fixture();
  delete m.waypoints[0].actions[0].durationS;
  assert.equal(missionFromSnapshot(JSON.stringify(m)).waypoints[0].actions[0].durationS, 2);
});
