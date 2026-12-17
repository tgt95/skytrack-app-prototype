import { generateGazeboSdfPackageFiles } from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { loadWorldGlbAssetBlob } from "@/features/library/database/world-glb-assets";
import { worldRevisionFor } from "@/features/library/database/world-management-store";
import { libraryToastManager } from "@/features/library/library-toast-manager";
import { downloadWorldText } from "./world-calibration-workspace-utils";

export function copyWorldCalibrationPath(world: WorkspaceWorldRecord) {
  const path = `~/SkyTrack/worlds/${world.worldCode ?? world.id}/original/${world.glbFileName ?? "world.glb"}`;
  void navigator.clipboard.writeText(path).then(
    () => libraryToastManager.add({ title: "World path copied." }),
    () => libraryToastManager.add({ title: "Could not copy World path." }),
  );
}

export function openWorldCalibrationFolder(world: WorkspaceWorldRecord) {
  const folderPath = `~/SkyTrack/worlds/${world.worldCode ?? world.id}/original`;
  void navigator.clipboard?.writeText(folderPath).then(
    () => libraryToastManager.add({ title: `Folder path copied: ${folderPath}` }),
    () => libraryToastManager.add({ title: `World folder: ${folderPath}` }),
  );
}

export async function exportWorldCalibrationModel(world: WorkspaceWorldRecord, setSaving: (saving: boolean) => void) {
  if (!world.glbAssetId) {
    libraryToastManager.add({ title: "Original GLB is unavailable." });
    return;
  }
  setSaving(true);
  try {
    const blob = await loadWorldGlbAssetBlob(world.glbAssetId, "model");
    if (!blob) throw new Error("Missing asset");
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = world.glbFileName ?? `${world.worldCode ?? world.id}.glb`;
    anchor.click();
    URL.revokeObjectURL(url);
  } catch {
    libraryToastManager.add({ title: "Original GLB could not be exported." });
  } finally {
    setSaving(false);
  }
}

export function exportWorldCalibrationSdf(world: WorkspaceWorldRecord, revision?: number) {
  const revisionValue = worldRevisionFor(world, revision);
  const files = generateGazeboSdfPackageFiles({
    worldCode: world.worldCode ?? world.id,
    name: world.name,
    glbFileName: world.glbFileName ?? "world.glb",
    revision: revisionValue,
  });
  downloadWorldText("model.sdf", files.modelSdf, "application/sdf+xml");
  downloadWorldText("model.config", files.modelConfig, "application/xml");
}
