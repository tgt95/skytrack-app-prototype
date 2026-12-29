import projectsSeed from "./projects.json";
import leevilleMissionSeed from "./missions/leeville-pike-flight.json";
import constructionInspectionMissionSeed from "./missions/construction-inspection.json";
import riceFieldMissionSeed from "./missions/rice-field.json";
import satoriniMissionSeed from "./missions/satorini-island-reconnaissance.json";
import bitexcoMissionSeed from "./missions/bitexco-reconnaissance.json";
import thanhAnMissionSeed from "./missions/thanh-an-dau-tieng.json";
import santoriniMapSceneSeed from "./map-data/santorini-map-scene.json";
import santoriniTerrainSeed from "./map-data/santorini-terrain.json";
import bitexcoMapSceneSeed from "./map-data/bitexco-map-scene.json";
import bitexcoTerrainSeed from "./map-data/bitexco-terrain.json";
import thanhAnMapSceneSeed from "./map-data/thanh-an-dau-tieng-map-scene.json";
import thanhAnTerrainSeed from "./map-data/thanh-an-dau-tieng-terrain.json";
import { BITEXCO_SAMPLE_MISSION_ID, SATORINI_SAMPLE_MISSION_ID } from "@/features/library/database/sample-mission-ids";
import type { LibProject } from "@/features/library/database/store";
import type { MissionMapSceneLayer, MissionTerrainLayer } from "@/domain/mission-model";

type ProjectValidator = (value: unknown) => value is LibProject;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function seedProjects(isProject: ProjectValidator): LibProject[] {
  if (!Array.isArray(projectsSeed) || !projectsSeed.every(isProject)) return [];

  return (projectsSeed as LibProject[]).map((project) => ({
    ...project,
    missions: project.missions.map((mission) =>
      mission.id === "m-local-mww4lv4v-101"
        ? {
            ...mission,
            missionData: JSON.stringify(thanhAnMissionSeed),
            mapSceneLayer: thanhAnMapSceneSeed as unknown as MissionMapSceneLayer,
            terrainLayer: thanhAnTerrainSeed as MissionTerrainLayer,
          }
        : mission.id === "m-local-mxvjnpdu-101"
          ? {
              ...mission,
              missionData: JSON.stringify(constructionInspectionMissionSeed),
            }
          : mission.id === "m-local-mxvb5j3w-101"
            ? {
                ...mission,
                missionData: JSON.stringify(riceFieldMissionSeed),
              }
            : mission.id === "m-local-mwgqzezc-101"
              ? {
                  ...mission,
                  missionData: JSON.stringify(leevilleMissionSeed),
                }
              : mission.id === SATORINI_SAMPLE_MISSION_ID
                ? {
                    ...mission,
                    missionData: JSON.stringify(satoriniMissionSeed),
                    mapSceneLayer: santoriniMapSceneSeed as unknown as MissionMapSceneLayer,
                    terrainLayer: santoriniTerrainSeed as MissionTerrainLayer,
                  }
                : mission.id === BITEXCO_SAMPLE_MISSION_ID
                  ? {
                      ...mission,
                      missionData: JSON.stringify(bitexcoMissionSeed),
                      mapSceneLayer: bitexcoMapSceneSeed as unknown as MissionMapSceneLayer,
                      terrainLayer: bitexcoTerrainSeed as MissionTerrainLayer,
                    }
                  : mission,
    ),
  }));
}

export function alignSatoriniSeedMission(
  projects: LibProject[],
  findMissionRecord: (
    projects: LibProject[],
    missionId: string,
  ) => { project: LibProject; mission: LibProject["missions"][number] } | null,
  isRecordValue: (value: unknown) => value is Record<string, unknown>,
): LibProject[] {
  const record = findMissionRecord(projects, SATORINI_SAMPLE_MISSION_ID);
  if (!record?.mission.missionData || !record.mission.mapSceneLayer) return projects;

  try {
    const snapshot: unknown = JSON.parse(record.mission.missionData);
    if (!isRecordValue(snapshot) || !isRecordValue(snapshot.origin)) return projects;
    const origin = snapshot.origin;
    const alreadyAtSample =
      Math.abs(Number(origin.lat) - record.mission.mapSceneLayer.center.lat) < 0.000001 &&
      Math.abs(Number(origin.lng) - record.mission.mapSceneLayer.center.lon) < 0.000001;
    if (alreadyAtSample) return projects;
    const hasLegacySeedOrigin =
      Math.abs(Number(origin.lat) - 36.4071112) < 0.000001 && Math.abs(Number(origin.lng) - 25.4566637) < 0.000001;
    if (!hasLegacySeedOrigin) return projects;

    const center = Array.isArray(snapshot.areas) ? snapshot.areas.find(isRecord)?.center : null;
    if (!isRecordValue(center) || typeof center.x !== "number" || typeof center.y !== "number") return projects;
    const offsetX = center.x;
    const offsetY = center.y;
    const shiftCoordinates = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(shiftCoordinates);
        return;
      }
      if (!isRecordValue(value)) return;
      if (typeof value.x === "number" && typeof value.y === "number") {
        value.x = Math.round((value.x - offsetX) * 1000) / 1000;
        value.y = Math.round((value.y - offsetY) * 1000) / 1000;
      }
      Object.values(value).forEach(shiftCoordinates);
    };
    shiftCoordinates(snapshot);
    snapshot.origin = {
      lat: record.mission.mapSceneLayer.center.lat,
      lng: record.mission.mapSceneLayer.center.lon,
      attribution: {
        label: "© OpenStreetMap contributors",
        href: "https://www.openstreetmap.org/copyright",
      },
    };
    const missionData = JSON.stringify(snapshot);
    return projects.map((project) => ({
      ...project,
      missions: project.missions.map((mission) =>
        mission.id === SATORINI_SAMPLE_MISSION_ID ? { ...mission, missionData } : mission,
      ),
    }));
  } catch {
    return projects;
  }
}

export function ensureLeevilleMission(projects: LibProject[], isProject: ProjectValidator): LibProject[] {
  const seedProject = seedProjects(isProject).find((project) =>
    project.missions.some((mission) => mission.id === "m-local-mwgqzezc-101"),
  );
  const seedMission = seedProject?.missions.find((mission) => mission.id === "m-local-mwgqzezc-101");
  if (!seedProject || !seedMission) return projects;
  const existing = projects.flatMap((project) => project.missions).find((mission) => mission.id === seedMission.id);
  if (existing) {
    return projects.map((project) => ({
      ...project,
      missions: project.missions.map((mission) => {
        if (mission.id !== seedMission.id || !mission.missionData) return mission;
        try {
          const current = JSON.parse(mission.missionData) as {
            areas?: Array<Record<string, unknown>>;
            aiWorkflows?: Array<Record<string, unknown>>;
            selectedAIModelIds?: unknown;
            avoids?: Array<Record<string, unknown>>;
          };
          const seeded = JSON.parse(seedMission.missionData ?? "{}") as {
            areas?: Array<Record<string, unknown>>;
            aiWorkflows?: Array<Record<string, unknown>>;
            selectedAIModelIds?: string[];
            avoids?: Array<Record<string, unknown>>;
          };
          if (
            !Array.isArray(current.areas) ||
            !Array.isArray(seeded.areas) ||
            !Array.isArray(current.aiWorkflows) ||
            !Array.isArray(seeded.aiWorkflows)
          )
            return mission;
          const seededPitchByArea = new Map(
            seeded.areas.flatMap((area) => {
              const pitch = (area.reconnaissance as Record<string, unknown> | undefined)?.gimbalPitchDeg;
              return typeof area.id === "string" && typeof pitch === "number" ? [[area.id, pitch] as const] : [];
            }),
          );
          const areas = current.areas.map((area) => {
            const pitch = typeof area.id === "string" ? seededPitchByArea.get(area.id) : undefined;
            if (pitch === undefined) return area;
            const reconnaissance = (area.reconnaissance as Record<string, unknown> | undefined) ?? {};
            return {
              ...area,
              reconnaissance: { ...reconnaissance, gimbalPitchDeg: pitch },
            };
          });
          const seededWorkflowsById = new Map(seeded.aiWorkflows.map((workflow) => [workflow.id, workflow]));
          const aiWorkflows = current.aiWorkflows.map((workflow) => {
            const seededWorkflow = seededWorkflowsById.get(workflow.id);
            if (!seededWorkflow) return workflow;
            return {
              ...workflow,
              ...(!Object.prototype.hasOwnProperty.call(workflow, "modelId")
                ? { modelId: seededWorkflow.modelId }
                : {}),
              ...(!Object.prototype.hasOwnProperty.call(workflow, "objectClass")
                ? { objectClass: seededWorkflow.objectClass }
                : {}),
            };
          });
          const currentWorkflowModelIds = [
            ...new Set(
              aiWorkflows.flatMap((workflow) =>
                typeof workflow.modelId === "string" && workflow.modelId.length > 0 ? [workflow.modelId] : [],
              ),
            ),
          ];
          const selectedAIModelIds = Array.isArray(current.selectedAIModelIds)
            ? current.selectedAIModelIds.filter(
                (modelId): modelId is string =>
                  typeof modelId === "string" && modelId.length > 0 && modelId.length <= 128,
              )
            : currentWorkflowModelIds.length > 0
              ? currentWorkflowModelIds
              : (seeded.selectedAIModelIds ?? []);
          const avoids = current.avoids && current.avoids.length > 0 ? current.avoids : (seeded.avoids ?? []);
          return {
            ...mission,
            missionData: JSON.stringify({
              ...current,
              areas,
              aiWorkflows,
              selectedAIModelIds,
              avoids,
            }),
          };
        } catch {
          return mission;
        }
      }),
    }));
  }
  const ownerProject = projects.find((project) => project.id === seedProject.id);
  if (!ownerProject) return [...projects, seedProject];
  return projects.map((project) =>
    project.id === ownerProject.id ? { ...project, missions: [...project.missions, seedMission] } : project,
  );
}
