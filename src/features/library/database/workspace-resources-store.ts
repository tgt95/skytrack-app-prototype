import { STORAGE_KEYS, STORAGE_VERSIONS } from "@/shared/storage-keys";
import aiModelSeeds from "./seeds/ai-models.json";
import {
  bundledSampleWorlds,
  migrateLegacySampleWorlds,
} from "./workspace-world-seeds";

export type ResourceStatus = "Sample" | "Draft" | "Registered" | "Archived";
export type AIModelStatus = ResourceStatus | "Ready";
export type AIModelOrigin = "skytrack" | "workspace" | "user-upload";
export type WorldSourceType = "none" | "mission" | "flight-reference";

export interface WorkspaceWorldRecord {
  id: string;
  workspaceId: string;
  name: string;
  location: string;
  status: ResourceStatus;
  sourceType: WorldSourceType;
  sourceMissionId: string;
  sourceMissionLabel: string;
  sourceFlightReference: string;
  reconstructionReference: string;
  note: string;
  /** Local IndexedDB relationship for imported 3D Worlds. */
  glbAssetId?: string;
  glbFileName?: string;
  glbFileSize?: number;
}

export interface WorkspaceMapDatasetRecord {
  id: string;
  workspaceId: string;
  name: string;
  status: ResourceStatus;
  /** IndexedDB relationship for imported GeoJSON and MapSpace scene data. */
  mapDataAssetId?: string;
  mapDataFileCount?: number;
  mapDataFeatureCount?: number;
  mapDataHasTerrain?: boolean;
}

export interface WorkspaceAIModelRecord {
  id: string;
  workspaceId: string;
  origin?: AIModelOrigin;
  uploadedBy?: string;
  name: string;
  description?: string;
  version: string;
  task: string;
  inputModality: string;
  compatibility: string;
  status: AIModelStatus;
  assetReference: string;
  note: string;
  packageFileName?: string;
  packageFileSize?: number;
  thumbnailDataUrl?: string;
}

export interface WorkspaceResourceState {
  version: 2;
  worlds: WorkspaceWorldRecord[];
  mapDatasets: WorkspaceMapDatasetRecord[];
  aiModels: WorkspaceAIModelRecord[];
  personalAIModelSampleSeeded?: boolean;
}

export const WORKSPACE_RESOURCES_STORAGE_KEY = STORAGE_KEYS.workspaceResources;
const SEEDED_AI_MODELS = aiModelSeeds.models as WorkspaceAIModelRecord[];
const PERSONAL_AI_MODEL_SAMPLE = SEEDED_AI_MODELS.find(
  (model) => model.origin === "user-upload",
);
const statuses: ResourceStatus[] = [
  "Sample",
  "Draft",
  "Registered",
  "Archived",
];
const sourceTypes: WorldSourceType[] = ["none", "mission", "flight-reference"];

function appendSeededAIModels(
  state: WorkspaceResourceState,
): WorkspaceResourceState {
  const aiModels = [...state.aiModels];
  let changed = false;
  for (const sample of SEEDED_AI_MODELS.filter(
    (model) => model.origin !== "user-upload",
  )) {
    const index = aiModels.findIndex((model) => model.id === sample.id);
    if (index < 0) {
      aiModels.push(sample);
      changed = true;
    }
  }

  if (PERSONAL_AI_MODEL_SAMPLE && !state.personalAIModelSampleSeeded) {
    const index = aiModels.findIndex(
      (model) => model.id === PERSONAL_AI_MODEL_SAMPLE.id,
    );
    if (index < 0) {
      aiModels.push(PERSONAL_AI_MODEL_SAMPLE);
    } else if (aiModels[index].packageFileSize !== undefined) {
      const sample = { ...aiModels[index] };
      delete sample.packageFileSize;
      aiModels[index] = sample;
    }
    changed = true;
  } else if (PERSONAL_AI_MODEL_SAMPLE) {
    const index = aiModels.findIndex(
      (model) => model.id === PERSONAL_AI_MODEL_SAMPLE.id,
    );
    if (index >= 0 && aiModels[index].packageFileSize !== undefined) {
      const sample = { ...aiModels[index] };
      delete sample.packageFileSize;
      aiModels[index] = sample;
      changed = true;
    }
  }

  return changed
    ? { ...state, aiModels, personalAIModelSampleSeeded: true }
    : state;
}

function seedState(): WorkspaceResourceState {
  const worlds = bundledSampleWorlds();
  return {
    version: STORAGE_VERSIONS.workspaceResources,
    worlds,
    mapDatasets: [],
    aiModels: SEEDED_AI_MODELS,
    personalAIModelSampleSeeded: true,
  };
}

function appendBundledSampleWorlds(
  state: WorkspaceResourceState,
): WorkspaceResourceState {
  const worlds = [...state.worlds];
  for (const sample of bundledSampleWorlds()) {
    if (!worlds.some((world) => world.id === sample.id)) worlds.push(sample);
  }
  return worlds.length === state.worlds.length ? state : { ...state, worlds };
}

function isWorld(value: unknown): value is WorkspaceWorldRecord {
  if (!value || typeof value !== "object") return false;
  const world = value as Partial<WorkspaceWorldRecord>;
  return (
    typeof world.id === "string" &&
    typeof world.workspaceId === "string" &&
    typeof world.name === "string" &&
    typeof world.location === "string" &&
    statuses.includes(world.status as ResourceStatus) &&
    sourceTypes.includes(world.sourceType as WorldSourceType) &&
    typeof world.sourceMissionId === "string" &&
    typeof world.sourceMissionLabel === "string" &&
    typeof world.sourceFlightReference === "string" &&
    typeof world.reconstructionReference === "string" &&
    typeof world.note === "string" &&
    (world.glbAssetId === undefined || typeof world.glbAssetId === "string") &&
    (world.glbFileName === undefined ||
      typeof world.glbFileName === "string") &&
    (world.glbFileSize === undefined || typeof world.glbFileSize === "number")
  );
}

function isMapDataset(value: unknown): value is WorkspaceMapDatasetRecord {
  if (!value || typeof value !== "object") return false;
  const dataset = value as Partial<WorkspaceMapDatasetRecord>;
  return (
    typeof dataset.id === "string" &&
    typeof dataset.workspaceId === "string" &&
    typeof dataset.name === "string" &&
    statuses.includes(dataset.status as ResourceStatus) &&
    typeof dataset.mapDataAssetId === "string" &&
    (dataset.mapDataFileCount === undefined ||
      typeof dataset.mapDataFileCount === "number") &&
    (dataset.mapDataFeatureCount === undefined ||
      typeof dataset.mapDataFeatureCount === "number") &&
    (dataset.mapDataHasTerrain === undefined ||
      typeof dataset.mapDataHasTerrain === "boolean")
  );
}

type LegacyMapDataWorld = WorkspaceWorldRecord & {
  mapDataAssetId?: string;
  mapDataFileCount?: number;
  mapDataFeatureCount?: number;
  mapDataHasTerrain?: boolean;
};

function migrateMapDataWorlds(
  state: WorkspaceResourceState,
  sourceWorlds: readonly LegacyMapDataWorld[] = state.worlds,
): WorkspaceResourceState {
  const mapDatasets = new Map(state.mapDatasets.map((item) => [item.id, item]));
  const worlds: WorkspaceWorldRecord[] = [];
  let changed = false;

  for (const world of sourceWorlds) {
    if (!world.mapDataAssetId) {
      const existingDataset = mapDatasets.get(world.id);
      const isLegacyDatasetShell =
        existingDataset &&
        !world.glbAssetId &&
        (world.id.startsWith("world-map-data-") ||
          world.note === "Imported map data");
      if (isLegacyDatasetShell) {
        changed = true;
        continue;
      }
      worlds.push(world);
      continue;
    }

    mapDatasets.set(world.id, {
      id: world.id,
      workspaceId: world.workspaceId,
      name: world.name,
      status: world.status,
      mapDataAssetId: world.mapDataAssetId,
      ...(world.mapDataFileCount !== undefined
        ? { mapDataFileCount: world.mapDataFileCount }
        : {}),
      ...(world.mapDataFeatureCount !== undefined
        ? { mapDataFeatureCount: world.mapDataFeatureCount }
        : {}),
      ...(world.mapDataHasTerrain !== undefined
        ? { mapDataHasTerrain: world.mapDataHasTerrain }
        : {}),
    });
    const {
      mapDataAssetId: _mapDataAssetId,
      mapDataFileCount: _mapDataFileCount,
      mapDataFeatureCount: _mapDataFeatureCount,
      mapDataHasTerrain: _mapDataHasTerrain,
      ...worldRecord
    } = world;
    if (world.glbAssetId) worlds.push(worldRecord);
    changed = true;
  }

  return changed
    ? { ...state, worlds, mapDatasets: [...mapDatasets.values()] }
    : state;
}

function isAIModel(value: unknown): value is WorkspaceAIModelRecord {
  if (!value || typeof value !== "object") return false;
  const model = value as Partial<WorkspaceAIModelRecord>;
  return (
    typeof model.id === "string" &&
    typeof model.workspaceId === "string" &&
    typeof model.name === "string" &&
    (model.description === undefined ||
      typeof model.description === "string") &&
    typeof model.version === "string" &&
    typeof model.task === "string" &&
    typeof model.inputModality === "string" &&
    typeof model.compatibility === "string" &&
    (statuses.includes(model.status as ResourceStatus) ||
      model.status === "Ready") &&
    typeof model.assetReference === "string" &&
    typeof model.note === "string" &&
    (model.origin === undefined ||
      model.origin === "skytrack" ||
      model.origin === "workspace" ||
      model.origin === "user-upload") &&
    (model.uploadedBy === undefined || typeof model.uploadedBy === "string") &&
    (model.packageFileName === undefined ||
      typeof model.packageFileName === "string") &&
    (model.packageFileSize === undefined ||
      typeof model.packageFileSize === "number") &&
    (model.thumbnailDataUrl === undefined ||
      (typeof model.thumbnailDataUrl === "string" &&
        model.thumbnailDataUrl.length <= 200_000 &&
        model.thumbnailDataUrl.startsWith("data:image/jpeg;base64,")))
  );
}

export function loadWorkspaceResources(): WorkspaceResourceState {
  try {
    const raw = localStorage.getItem(WORKSPACE_RESOURCES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Omit<
        Partial<WorkspaceResourceState>,
        "version"
      > & { version?: number };
      const validPayloadVersion =
        parsed.version === 1 ||
        parsed.version === STORAGE_VERSIONS.workspaceResources;
      const validDatasets =
        parsed.version === 1 ||
        (Array.isArray(parsed.mapDatasets) &&
          parsed.mapDatasets.every(isMapDataset));
      if (
        validPayloadVersion &&
        validDatasets &&
        Array.isArray(parsed.worlds) &&
        parsed.worlds.every(isWorld) &&
        Array.isArray(parsed.aiModels) &&
        parsed.aiModels.every(isAIModel) &&
        (parsed.personalAIModelSampleSeeded === undefined ||
          typeof parsed.personalAIModelSampleSeeded === "boolean")
      ) {
        const legacySkyTrackAssignments = new Set<string>();
        const aiModels = parsed.aiModels.map((model) => {
          if (model.origin !== undefined) return model;
          if (
            !model.id.startsWith("sample-model-") ||
            legacySkyTrackAssignments.has(model.workspaceId)
          ) {
            return { ...model, origin: "workspace" as const };
          }
          legacySkyTrackAssignments.add(model.workspaceId);
          return { ...model, origin: "skytrack" as const };
        });
        const state = {
          version: STORAGE_VERSIONS.workspaceResources,
          worlds: parsed.worlds,
          mapDatasets: parsed.mapDatasets ?? [],
          aiModels,
          personalAIModelSampleSeeded:
            parsed.personalAIModelSampleSeeded === true,
        };
        const migratedMapData = migrateMapDataWorlds(
          state,
          parsed.worlds as LegacyMapDataWorld[],
        );
        const migratedWorlds =
          migrateLegacySampleWorlds(migratedMapData) ?? migratedMapData;
        const migrated = appendSeededAIModels(
          appendBundledSampleWorlds(migratedWorlds),
        );
        if (
          parsed.version !== STORAGE_VERSIONS.workspaceResources ||
          migrated !== state
        ) {
          saveWorkspaceResources(migrated);
          return migrated;
        }
        return migrated;
      }
    }
  } catch {
    /* Unavailable or corrupt storage falls back to clearly labeled samples. */
  }
  return seedState();
}

export function saveWorkspaceResources(state: WorkspaceResourceState): boolean {
  try {
    localStorage.setItem(
      WORKSPACE_RESOURCES_STORAGE_KEY,
      JSON.stringify({
        ...state,
        version: STORAGE_VERSIONS.workspaceResources,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function worldsForWorkspace(
  workspaceId: string,
): WorkspaceWorldRecord[] {
  return loadWorkspaceResources().worlds.filter(
    (world) => world.workspaceId === workspaceId,
  );
}

export function selectableWorldsForWorkspace(
  workspaceId: string,
): WorkspaceWorldRecord[] {
  return worldsForWorkspace(workspaceId).filter(
    (world) =>
      world.status === "Sample" ||
      world.status === "Registered" ||
      (world.status === "Draft" && Boolean(world.glbAssetId)),
  );
}

export function newWorkspaceWorld(
  id: string,
  workspaceId: string,
): WorkspaceWorldRecord {
  return {
    id,
    workspaceId,
    name: "",
    location: "",
    status: "Draft",
    sourceType: "none",
    sourceMissionId: "",
    sourceMissionLabel: "",
    sourceFlightReference: "",
    reconstructionReference: "",
    note: "",
  };
}
