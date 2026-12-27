import { bundledDroneAssetById } from "./bundled-drone-assets";
import { DRONE_GLB_STORE_NAME, withDroneGlbStore } from "./drone-glb-database";

export {
  closeDroneGlbDatabase,
  DRONE_GLB_DB_NAME,
  DRONE_GLB_DB_VERSION,
  DRONE_GLB_STORE_NAME,
} from "./drone-glb-database";

export interface DroneGlbAsset {
  id: string;
  fileName: string;
  fileSize: number;
  model: Blob;
}

function isBlobLike(value: unknown): value is Blob {
  return (
    value instanceof Blob ||
    (typeof value === "object" && value !== null && "size" in value && typeof (value as Blob).slice === "function")
  );
}

/** Persists a custom Drone Appearance GLB binary in IndexedDB. */
export async function saveDroneGlbAsset(asset: DroneGlbAsset): Promise<void> {
  if (!asset || typeof asset !== "object") {
    throw new Error("A valid DroneGlbAsset object must be provided to saveDroneGlbAsset.");
  }
  const cleanId = asset.id?.trim();
  if (!cleanId) {
    throw new Error('DroneGlbAsset must contain a non-empty string "id".');
  }
  if (!asset.fileName || typeof asset.fileName !== "string") {
    throw new Error('DroneGlbAsset must contain a valid string "fileName".');
  }
  if (typeof asset.fileSize !== "number" || asset.fileSize < 0) {
    throw new Error('DroneGlbAsset must contain a valid non-negative number "fileSize".');
  }
  if (!isBlobLike(asset.model)) {
    throw new Error('DroneGlbAsset must contain a valid Blob for "model".');
  }

  const record: DroneGlbAsset = {
    id: cleanId,
    fileName: asset.fileName,
    fileSize: asset.fileSize,
    model: asset.model,
  };

  await withDroneGlbStore("readwrite", (store) => {
    return new Promise<void>((resolve, reject) => {
      let request: IDBRequest;
      try {
        request = store.put(record);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        reject(new Error(`Failed to put drone GLB asset "${record.id}" into IndexedDB: ${message}`));
        return;
      }
      request.onsuccess = () => resolve();
      request.onerror = () =>
        reject(
          new Error(
            `Failed to save drone GLB asset "${record.id}" to store "${DRONE_GLB_STORE_NAME}": ${request.error?.message || "Unknown request error"}`,
          ),
        );
    });
  });
}

/** Loads a Drone GLB Blob by asset ID (fetching bundled assets or reading custom assets from IndexedDB). */
export async function loadDroneGlbAssetBlob(id: string): Promise<Blob | null> {
  const cleanId = id?.trim();
  if (!cleanId) {
    throw new Error("A valid non-empty asset ID must be provided to loadDroneGlbAssetBlob.");
  }

  const bundled = bundledDroneAssetById(cleanId);
  if (bundled) {
    const response = await fetch(bundled.url);
    if (!response.ok) {
      throw new Error(`Bundled drone GLB "${bundled.fileName}" could not be loaded (${response.status}).`);
    }
    return response.blob();
  }

  const result = await withDroneGlbStore<Record<string, unknown> | null>(
    "readonly",
    (store) =>
      new Promise<Record<string, unknown> | null>((resolve, reject) => {
        const request = store.get(cleanId);
        request.onsuccess = () => resolve((request.result as Record<string, unknown> | undefined) ?? null);
        request.onerror = () =>
          reject(
            new Error(
              `Failed to load drone GLB asset "${cleanId}" from store "${DRONE_GLB_STORE_NAME}": ${request.error?.message || "Unknown request error"}`,
            ),
          );
      }),
  );
  if (!result) return null;
  const blob = result.model;
  if (!isBlobLike(blob)) {
    throw new Error(`Persisted Drone GLB asset "${cleanId}" has an invalid model Blob.`);
  }
  return blob;
}

/** Resolves raw GLB bytes for preview hydration from either a bundled asset URL or IndexedDB. */
export async function loadDroneGlbBytes(assetId: string): Promise<Uint8Array | null> {
  const blob = await loadDroneGlbAssetBlob(assetId);
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}

/** Deletes a custom Drone GLB asset from IndexedDB (no-op for bundled asset IDs). */
export async function deleteDroneGlbAsset(id: string): Promise<void> {
  const cleanId = id?.trim();
  if (!cleanId) {
    throw new Error("A valid non-empty asset ID must be provided to deleteDroneGlbAsset.");
  }
  if (bundledDroneAssetById(cleanId)) return;

  await withDroneGlbStore("readwrite", (store) => {
    return new Promise<void>((resolve, reject) => {
      let request: IDBRequest;
      try {
        request = store.delete(cleanId);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        reject(new Error(`Failed to issue delete request for drone GLB asset "${cleanId}": ${message}`));
        return;
      }
      request.onsuccess = () => resolve();
      request.onerror = () =>
        reject(
          new Error(
            `Failed to delete drone GLB asset "${cleanId}" from store "${DRONE_GLB_STORE_NAME}": ${request.error?.message || "Unknown request error"}`,
          ),
        );
    });
  });
}
