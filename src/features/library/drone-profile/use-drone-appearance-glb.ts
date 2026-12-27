import { useEffect, useState } from "react";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import { loadDroneGlbBytes, saveDroneGlbAsset } from "@/features/library/database/drone-glb-assets";
import { DEFAULT_GLB_ROTATION_DEGREES } from "./drone-appearance-fields";

function createDroneGlbAssetId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `drone-glb-${crypto.randomUUID()}`;
  }
  return `drone-glb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Manages asynchronous hydration, rotation state, and IndexedDB persistence for a
 * DroneProfileEditorPage draft's imported GLB appearance.
 */
export function useDroneAppearanceGlb(
  profile: WorkspaceDroneProfile | null,
  {
    patchDraft,
    clearError,
    bumpResetKey,
  }: {
    patchDraft: (patch: Partial<WorkspaceDroneProfile>) => void;
    clearError: () => void;
    bumpResetKey: () => void;
  },
) {
  const [sourceBytes, setSourceBytes] = useState<Uint8Array | null>(null);
  const [pendingUploadBytes, setPendingUploadBytes] = useState<Uint8Array | null>(null);
  const [rotationDegrees, setRotationDegrees] = useState(
    profile?.appearanceGlbRotationDegrees ?? DEFAULT_GLB_ROTATION_DEGREES,
  );

  useEffect(() => {
    let cancelled = false;
    setSourceBytes(null);
    setPendingUploadBytes(null);
    setRotationDegrees(profile?.appearanceGlbRotationDegrees ?? DEFAULT_GLB_ROTATION_DEGREES);

    if (profile?.appearanceMode === "imported-glb" && profile.appearanceGlbAssetId) {
      void loadDroneGlbBytes(profile.appearanceGlbAssetId)
        .then((bytes) => {
          if (!cancelled && bytes) {
            setSourceBytes(bytes);
          }
        })
        .catch(() => {
          // Keep sourceBytes null when the asset cannot be loaded.
        });
    }

    return () => {
      cancelled = true;
    };
  }, [profile]);

  const handleImport = (thumbnailDataUrl: string, fileName: string, bytes: Uint8Array, nextRotationDegrees: number) => {
    setSourceBytes(bytes);
    setPendingUploadBytes(bytes);
    setRotationDegrees(nextRotationDegrees);
    patchDraft({
      appearanceMode: "imported-glb",
      appearanceGlbThumbnailDataUrl: thumbnailDataUrl,
      appearanceGlbFileName: fileName,
      appearanceGlbRotationDegrees: nextRotationDegrees,
    });
    clearError();
  };

  const handleRotationChange = (nextRotationDegrees: number) => {
    setRotationDegrees(nextRotationDegrees);
    patchDraft({ appearanceGlbRotationDegrees: nextRotationDegrees });
    bumpResetKey();
  };

  const handleThumbnailChange = (thumbnailDataUrl: string, nextRotationDegrees: number) => {
    setRotationDegrees(nextRotationDegrees);
    patchDraft({
      appearanceMode: "imported-glb",
      appearanceGlbThumbnailDataUrl: thumbnailDataUrl,
      appearanceGlbRotationDegrees: nextRotationDegrees,
    });
    clearError();
  };

  const persistPendingUpload = async (draft: WorkspaceDroneProfile): Promise<string | undefined> => {
    if (draft.appearanceMode !== "imported-glb" || !pendingUploadBytes) {
      return draft.appearanceGlbAssetId;
    }
    const assetId = createDroneGlbAssetId();
    const bytesCopy = new Uint8Array(pendingUploadBytes.byteLength);
    bytesCopy.set(pendingUploadBytes);
    await saveDroneGlbAsset({
      id: assetId,
      fileName: draft.appearanceGlbFileName || "drone.glb",
      fileSize: bytesCopy.byteLength,
      model: new Blob([bytesCopy.buffer], { type: "model/gltf-binary" }),
    });
    return assetId;
  };

  return {
    sourceBytes,
    setSourceBytes,
    pendingUploadBytes,
    rotationDegrees,
    setRotationDegrees,
    handleImport,
    handleRotationChange,
    handleThumbnailChange,
    persistPendingUpload,
  };
}
