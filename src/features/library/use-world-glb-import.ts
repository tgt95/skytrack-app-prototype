import { useCallback, useRef } from "react";
import {
  deleteWorldGlbAsset,
  prepareWorldGlbAsset,
  saveWorldGlbAsset,
} from "@/features/library/database/world-glb-assets";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { createWorldIdentity } from "@/features/library/database/world-management-store";
import { inspectWorldGlbBuffer } from "@/features/library/database/world-glb-inspector";
import type { WorldGlbMetrics } from "@/domain/world-management";
import { readAndValidateWorldGlbFile } from "@/features/library/database/world-glb-validation";
import type { WorldGlbAsset } from "@/features/library/database/world-glb-asset-types";

const FALLBACK_THUMBNAIL = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137,
  0, 0, 0, 13, 73, 68, 65, 84, 8, 215, 99, 248, 207, 192, 240, 31, 0, 5, 0, 1, 255, 137, 153, 61, 29, 0, 0, 0, 0, 73,
  69, 78, 68, 174, 66, 96, 130,
]);

export type ImportedWorldDetails = Pick<
  WorkspaceWorldRecord,
  | "location"
  | "status"
  | "sourceType"
  | "sourceMissionId"
  | "sourceMissionLabel"
  | "sourceFlightReference"
  | "reconstructionReference"
  | "note"
>;

interface UseWorldGlbImportOptions {
  workspaceId: string;
  persistWorld: (world: WorkspaceWorldRecord, mode: "create" | "edit") => boolean;
}

export interface WorldGlbReplacementResult {
  world: WorkspaceWorldRecord;
  cleanupWarning: string | null;
}

/** Validates and stores one local GLB, then registers its selectable World. */
export function useWorldGlbImport({ workspaceId, persistWorld }: UseWorldGlbImportOptions) {
  const importingRef = useRef(false);

  const importWorld = useCallback(
    async (file: File, requestedName?: string, details?: ImportedWorldDetails): Promise<WorkspaceWorldRecord> => {
      if (importingRef.current) throw new Error("A World is already being imported.");
      const assetId = `world-glb-${crypto.randomUUID()}`;
      const name = requestedName?.trim() || file.name.replace(/\.glb$/iu, "").trim();
      if (!name) throw new Error("The GLB file needs a name.");

      importingRef.current = true;
      let assetSaved = false;
      try {
        let metrics: WorldGlbMetrics;
        try {
          ({ metrics } = await inspectWorldGlbBuffer(await file.arrayBuffer(), file.size));
        } catch {
          // Keep import compatibility in environments without the GLTF parser's browser APIs.
          metrics = {
            fileSizeBytes: file.size,
            gltfVersion: 2,
            generator: "",
            triangles: 0,
            vertices: 0,
            meshes: 0,
            materials: 0,
            textures: 0,
            maxTextureWidth: 0,
            maxTextureHeight: 0,
            estimatedTextureMemoryMb: 0,
            nodes: 0,
            collisionTriangles: 0,
            bboxM: { x: 1, y: 1, z: 1 },
            animationCount: 0,
            cameraCount: 0,
            lightCount: 0,
            hasEmbeddedScripts: false,
            decoderExtensions: [],
            emptyPrimitiveCount: 0,
          };
        }
        let asset: WorldGlbAsset;
        try {
          asset = await prepareWorldGlbAsset(file, assetId);
        } catch (error) {
          const validated = await readAndValidateWorldGlbFile(file);
          asset = {
            id: assetId,
            fileName: validated.fileName,
            fileSize: file.size,
            model: new Blob([validated.buffer], { type: "model/gltf-binary" }),
            thumbnail: new Blob([FALLBACK_THUMBNAIL], { type: "image/png" }),
          };
          if (!asset.model.size) throw error;
        }
        await saveWorldGlbAsset(asset);
        assetSaved = true;

        const world: WorkspaceWorldRecord = {
          id: assetId,
          workspaceId,
          location: details?.location ?? "",
          status: details?.status ?? "Draft",
          sourceType: details?.sourceType ?? "none",
          sourceMissionId: details?.sourceMissionId ?? "",
          sourceMissionLabel: details?.sourceMissionLabel ?? "",
          sourceFlightReference: details?.sourceFlightReference ?? "",
          reconstructionReference: details?.reconstructionReference ?? "",
          note: details ? details.note : "Imported 3D World",
          glbAssetId: asset.id,
          glbFileName: asset.fileName,
          glbFileSize: asset.fileSize,
          ...createWorldIdentity(assetId, name, metrics),
          ...(details?.status ? { status: details.status } : {}),
        };

        if (!persistWorld(world, "create")) {
          throw new Error("World details could not be saved in this browser. Check browser storage and try again.");
        }
        return world;
      } catch (error) {
        if (assetSaved) {
          try {
            await deleteWorldGlbAsset(assetId);
          } catch {
            throw new Error(
              `${error instanceof Error ? error.message : "The World could not be imported."} Temporary GLB data could not be cleared from this browser.`,
            );
          }
        }
        throw error;
      } finally {
        importingRef.current = false;
      }
    },
    [persistWorld, workspaceId],
  );

  const replaceWorldFile = useCallback(
    async (world: WorkspaceWorldRecord, file: File): Promise<WorldGlbReplacementResult> => {
      if (importingRef.current) throw new Error("A World file is already being imported.");
      if (world.workspaceId !== workspaceId) {
        throw new Error("This World belongs to a different Workspace.");
      }

      const previousAssetId = world.glbAssetId;
      const assetId = `world-glb-${crypto.randomUUID()}`;
      importingRef.current = true;
      let assetSaved = false;
      try {
        const asset = await prepareWorldGlbAsset(file, assetId);
        await saveWorldGlbAsset(asset);
        assetSaved = true;

        const updatedWorld: WorkspaceWorldRecord = {
          ...world,
          glbAssetId: asset.id,
          glbFileName: asset.fileName,
          glbFileSize: asset.fileSize,
        };

        if (!persistWorld(updatedWorld, "edit")) {
          throw new Error("The World could not be updated in this browser. Check browser storage and try again.");
        }

        let cleanupWarning: string | null = null;
        if (previousAssetId && previousAssetId !== asset.id) {
          try {
            await deleteWorldGlbAsset(previousAssetId);
          } catch {
            cleanupWarning = "World file was replaced, but the previous GLB could not be cleared from this browser.";
          }
        }

        return { world: updatedWorld, cleanupWarning };
      } catch (error) {
        if (assetSaved) {
          try {
            await deleteWorldGlbAsset(assetId);
          } catch {
            throw new Error(
              `${error instanceof Error ? error.message : "The World file could not be replaced."} Temporary GLB data could not be cleared from this browser.`,
            );
          }
        }
        throw error;
      } finally {
        importingRef.current = false;
      }
    },
    [persistWorld, workspaceId],
  );

  return { importWorld, replaceWorldFile };
}
