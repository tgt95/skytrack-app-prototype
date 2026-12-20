const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const projects = require("../src/features/library/database/seeds/projects.json");
const leevilleMission = require("../src/features/library/database/seeds/missions/leeville-pike-flight.json");
const constructionMission = require("../src/features/library/database/seeds/missions/construction-inspection.json");
const riceFieldMission = require("../src/features/library/database/seeds/missions/rice-field.json");
const { missionFromSnapshot } = require("../src/domain/mission-model.ts");
const { resolveMissionWorldAssetId } = require("../src/features/library/cards/mission-world-asset.ts");

const previewDir = path.join(__dirname, "../src/features/library/database/worlds/previews");

test("p1 seeds the restorable Leeville Pike mission", () => {
  const project = projects.find((item) => item.id === "p1");
  assert.ok(project, "the p1 project seed exists");
  assert.equal(project.name, "Tuan's project");

  const missionRecord = project.missions.find((item) => item.id === "m-local-mwgqzezc-101");
  assert.ok(missionRecord, "the Leeville Pike mission record exists");
  const mission = missionFromSnapshot(JSON.stringify(leevilleMission));
  assert.equal(mission.name, "Leeville Pike Flight");
  assert.equal(mission.worldType, "3D");
  assert.equal(mission.world, "Leeville Pike roof assessment");
  assert.equal(mission.waypoints.length, 26);
  assert.equal(mission.areas.length, 2);
  assert.equal(mission.avoids.length, 1);
  assert.equal(mission.aiWorkflows.length, 2);
  assert.equal(
    resolveMissionWorldAssetId(mission, [
      {
        id: "sample-world-tuan-workspace-leeville-pike-roof-assessment",
        name: "Leeville Pike roof assessment",
        glbAssetId: "bundled-world-leeville-pike-roof-assessment",
      },
    ]),
    "bundled-world-leeville-pike-roof-assessment",
  );
});

test("p1 seeds the current construction and farm missions with bundled Worlds", () => {
  const project = projects.find((item) => item.id === "p1");
  assert.ok(project, "the p1 project seed exists");
  assert.deepEqual(
    project.missions.slice(0, 3).map((mission) => mission.name),
    ["Construction inspection", "Rice Field", "Leeville Pike Flight"],
  );

  const missionCases = [
    {
      recordId: "m-local-mxvjnpdu-101",
      snapshot: constructionMission,
      name: "Construction inspection",
      world: "Hartmann construction progress Lebanon TN 3 25",
      worldId: "sample-world-tuan-workspace-hartmann-construction-progress-lebanon-tn-3-25",
      assetId: "bundled-world-hartmann-construction-progress-lebanon-tn-3-25",
      waypointCount: 135,
      areaCount: 2,
    },
    {
      recordId: "m-local-mxvb5j3w-101",
      snapshot: riceFieldMission,
      name: "Rice Field",
      world: "Village country road country house and farm",
      worldId: "sample-world-tuan-workspace-village-country-road-country-house-and-farm",
      assetId: "bundled-world-village-country-road-country-house-and-farm",
      waypointCount: 35,
      areaCount: 1,
    },
  ];

  for (const item of missionCases) {
    const record = project.missions.find((mission) => mission.id === item.recordId);
    assert.ok(record, `${item.name} seed record exists`);
    assert.equal(record.world, item.world);
    assert.equal(record.worldId, item.worldId);
    assert.equal(item.snapshot.id, item.recordId);
    assert.equal(item.snapshot.worldId, item.worldId);

    const mission = missionFromSnapshot(JSON.stringify(item.snapshot));
    assert.equal(mission.name, item.name);
    assert.equal(mission.worldType, "3D");
    assert.equal(mission.waypoints.length, item.waypointCount);
    assert.equal(mission.areas.length, item.areaCount);
    assert.equal(
      resolveMissionWorldAssetId(mission, [{ id: item.worldId, name: item.world, glbAssetId: item.assetId }]),
      item.assetId,
    );
  }
});

test("3D mission thumbnails resolve workspace IDs and legacy GLB asset IDs", () => {
  const railroadWorld = {
    id: "sample-world-tuan-workspace-750-railroad-ave",
    name: "750 Railroad Ave",
    glbAssetId: "bundled-world-750-railroad-ave",
  };
  const worlds = [railroadWorld];

  assert.equal(
    resolveMissionWorldAssetId({ worldId: railroadWorld.id, world: railroadWorld.name }, worlds),
    railroadWorld.glbAssetId,
  );
  assert.equal(
    resolveMissionWorldAssetId({ worldId: railroadWorld.glbAssetId, world: railroadWorld.name }, worlds),
    railroadWorld.glbAssetId,
  );
  assert.equal(resolveMissionWorldAssetId({ world: railroadWorld.name }, worlds), railroadWorld.glbAssetId);
  assert.equal(resolveMissionWorldAssetId({ worldId: "missing-world", world: railroadWorld.name }, worlds), undefined);
});

test("all bundled World preview assets are valid transparent RGBA PNG files", () => {
  const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  for (const fileName of [
    "750-railroad-ave.png",
    "leeville-pike.png",
    "55-acres-uselton-rd.png",
    "community-clubhouse-stonebridge-lebanon-tn.png",
    "village-country-road-country-house-and-farm.png",
    "hartmann-construction-progress-lebanon-tn-3-25.png",
  ]) {
    const file = fs.readFileSync(path.join(previewDir, fileName));
    assert.deepEqual(file.subarray(0, pngSignature.length), pngSignature);
    // PNG IHDR color type byte at offset 25 must be 6 (RGBA) so bg-muted shows behind the terrain.
    assert.equal(file[25], 6, `${fileName} uses RGBA color type`);
    assert.ok(file.length > 10_000, `${fileName} contains a rendered preview`);
  }
});
