const test = require("node:test");
const assert = require("node:assert/strict");
const {
  emptyMission,
  generateAreaCapturePath,
  generateAreaScan,
  missionFromCode,
  missionFromSnapshot,
  missionToCode,
  snapshotOf,
} = require("../src/domain/mission-model.ts");
const { recomputeGeneratedMission } = require("../src/domain/mission-generation.ts");
const { resolveDroneCameraProfile } = require("../src/shared/drone-camera.ts");
const satoriniSeed = require("../src/features/library/database/seeds/missions/satorini-island-reconnaissance.json");

const x500Profile = resolveDroneCameraProfile("x500-livox", "Drone x500 Livox Mid 360");

function cameraForArea() {
  return x500Profile;
}

function fixtureMission() {
  const mission = {
    ...emptyMission(),
    id: "area-scan-rehydration",
    name: "Area scan rehydration",
    worldType: "2D",
    droneId: "x500-livox",
    vehicle: "Drone x500 Livox Mid 360",
    routes: [{ id: "route-1", label: "Route 1", targetSpeedMS: 2 }],
    sequenceOrder: [{ type: "area", id: "area-1" }],
    areas: [
      {
        id: "area-1",
        label: "Area 1",
        points: [
          { x: 0, y: 0 },
          { x: 80, y: 0 },
          { x: 80, y: 60 },
          { x: 0, y: 60 },
        ],
        lineSpacingM: 6,
        orientationDeg: 0,
        paddingM: 0,
        baseAltM: 0,
        reconnaissance: { enabled: true, altitudeM: 80, frontOverlapPct: 70, sideOverlapPct: 60 },
      },
    ],
  };
  return recomputeGeneratedMission(mission, mission, { cameraProfileForArea: cameraForArea });
}

function assertProfileScan(area, mission) {
  const expected = generateAreaScan(area, x500Profile);
  const fallback = generateAreaScan(area);
  assert.equal(area.scanLines.length, expected.length);
  assert.notEqual(area.scanLines.length, fallback.length);
  const generated = mission.waypoints.filter((waypoint) => waypoint.generatedByArea === area.id);
  assert.equal(generated.length, generateAreaCapturePath(area, expected, x500Profile).length);
  assert.ok(generated.length > 2);
}

test("snapshot restore rebuilds Area scan lanes with assigned drone camera profile", () => {
  const source = fixtureMission();
  const snapshot = snapshotOf(source);
  const restored = missionFromSnapshot(snapshot, { cameraProfileForArea: cameraForArea });

  assertProfileScan(restored.areas[0], restored);
});

test("snapshot restore replaces stale Recon scan lines when camera profile is supplied", () => {
  const source = fixtureMission();
  const snapshot = JSON.parse(snapshotOf(source));
  snapshot.areas[0].scanLines = [
    [
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ],
  ];
  const restored = missionFromSnapshot(JSON.stringify(snapshot), { cameraProfileForArea: cameraForArea });

  assert.deepEqual(restored.areas[0].scanLines, generateAreaScan(restored.areas[0], x500Profile));
  assert.deepEqual(restored.waypoints, source.waypoints);
});

test("mission code import rebuilds Area scan lanes with assigned drone camera profile", () => {
  const source = fixtureMission();
  const result = missionFromCode(missionToCode(source), source, { cameraProfileForArea: cameraForArea });

  assert.equal(result.error, null);
  assert.ok(result.mission);
  assertProfileScan(result.mission.areas[0], result.mission);
});

test("one-argument snapshot restore remains supported", () => {
  const source = fixtureMission();
  const restored = missionFromSnapshot(snapshotOf(source));

  assert.ok(restored.areas[0].scanLines.length > 0);
});

test("Satorini seed keeps its current curated waypoints while rebuilding x500 scan lanes", () => {
  const restored = missionFromSnapshot(snapshotOf(satoriniSeed), { cameraProfileForArea: cameraForArea });
  const area = restored.areas[0];

  assert.equal(restored.waypoints.length, satoriniSeed.waypoints.length);
  assert.ok(area);
  assert.deepEqual(area.scanLines, generateAreaScan(area, x500Profile));
});
