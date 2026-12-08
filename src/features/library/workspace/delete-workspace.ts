import {
  DB_KEY,
  loadProjects,
  saveProjects,
} from "@/features/library/database/store";
import { STORAGE_KEYS } from "@/shared/storage-keys";
import {
  DRONE_DB_KEY,
  loadDroneProfiles,
  saveDroneProfiles,
} from "@/features/library/database/drone-store";
import {
  loadWorkspaceResources,
  saveWorkspaceResources,
  WORKSPACE_RESOURCES_STORAGE_KEY,
} from "@/features/library/database/workspace-resources-store";
import {
  deleteWorldGlbAsset,
  loadWorldGlbAsset,
  saveWorldGlbAsset,
} from "@/features/library/database/world-glb-assets";
import type { WorldGlbAsset } from "@/features/library/database/world-glb-assets";
import {
  deleteMapDataAsset,
  loadMapDataAsset,
  saveMapDataAsset,
} from "@/features/library/database/world-map-data-store";
import type { MapDataAsset } from "@/features/library/database/world-map-data-store";
import {
  isSeedWorkspace,
  removeWorkspaceFromRegistry,
  WORKSPACES,
  WORKSPACES_STORAGE_KEY,
} from "./workspace-data";

const STORAGE_KEYS_TO_RESTORE = [
  DB_KEY,
  DRONE_DB_KEY,
  STORAGE_KEYS.legacyDroneProfiles,
  WORKSPACE_RESOURCES_STORAGE_KEY,
  WORKSPACES_STORAGE_KEY,
];

type StoredAsset<T> = { id: string; asset: T };

function captureStorage(): Map<string, string | null> {
  return new Map(
    STORAGE_KEYS_TO_RESTORE.map((key) => [key, localStorage.getItem(key)]),
  );
}

function restoreStorage(snapshot: Map<string, string | null>): void {
  for (const [key, value] of snapshot) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  }
}

async function restoreDeletedAssets(
  worldAssets: StoredAsset<WorldGlbAsset>[],
  mapAssets: StoredAsset<MapDataAsset>[],
): Promise<void> {
  await Promise.all([
    ...worldAssets.map(({ asset }) => saveWorldGlbAsset(asset)),
    ...mapAssets.map(({ asset }) => saveMapDataAsset(asset)),
  ]);
}

export async function deleteWorkspace(id: string) {
  if (isSeedWorkspace(id)) {
    throw new Error("Seed workspaces cannot be deleted yet.");
  }
  if (!WORKSPACES.some((workspace) => workspace.id === id)) {
    throw new Error("This workspace is no longer available.");
  }

  const storageSnapshot = captureStorage();
  const projects = loadProjects();
  const droneProfiles = loadDroneProfiles();
  const resources = loadWorkspaceResources();
  const worlds = resources.worlds.filter(
    (world) =>
      world.workspaceId === id && world.glbAssetId?.startsWith("world-glb-"),
  );
  const mapDatasets = resources.mapDatasets.filter(
    (dataset) => dataset.workspaceId === id && dataset.mapDataAssetId,
  );

  const worldAssets: StoredAsset<WorldGlbAsset>[] = [];
  for (const world of worlds) {
    const asset = await loadWorldGlbAsset(world.glbAssetId!);
    if (asset) worldAssets.push({ id: world.glbAssetId!, asset });
  }
  const mapAssets: StoredAsset<MapDataAsset>[] = [];
  for (const dataset of mapDatasets) {
    const asset = await loadMapDataAsset(dataset.mapDataAssetId!);
    if (asset) mapAssets.push({ id: dataset.mapDataAssetId!, asset });
  }

  try {
    for (const { id: assetId } of worldAssets) {
      await deleteWorldGlbAsset(assetId);
    }
    for (const { id: assetId } of mapAssets) {
      await deleteMapDataAsset(assetId);
    }

    if (
      !saveProjects(projects.filter((project) => project.workspaceId !== id)) ||
      !saveDroneProfiles(
        droneProfiles.filter((profile) => profile.workspaceId !== id),
      ) ||
      !saveWorkspaceResources({
        ...resources,
        worlds: resources.worlds.filter((world) => world.workspaceId !== id),
        mapDatasets: resources.mapDatasets.filter(
          (dataset) => dataset.workspaceId !== id,
        ),
        aiModels: resources.aiModels.filter(
          (model) => model.workspaceId !== id,
        ),
      })
    ) {
      throw new Error(
        "Workspace data could not be removed from browser storage.",
      );
    }
    localStorage.removeItem(STORAGE_KEYS.legacyDroneProfiles);

    const result = removeWorkspaceFromRegistry(id);
    return result;
  } catch (error) {
    try {
      restoreStorage(storageSnapshot);
      await restoreDeletedAssets(worldAssets, mapAssets);
    } catch {
      throw new Error(
        "Workspace deletion failed and some browser data could not be restored. Reload the app and check workspace data.",
      );
    }
    throw error;
  }
}
