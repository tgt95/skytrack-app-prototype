import { useCallback, useEffect, useMemo, useRef } from "react";
import type { StudioMission } from "@/domain/mission-model";
import type { MissionWorldOption } from "./studio-dialogs";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { useWorldGlbAsset } from "./use-world-glb-asset";
import { useWorldGlbImport } from "@/features/library/use-world-glb-import";
import { worldRevisionFor } from "@/features/library/database/world-management-store";
import { worldTransformFromRevision } from "@/domain/world-management";
import { worldTransformKey } from "@/features/scene/exclusion-volume-mesh";

export function useStudioWorldGlb({
  mission,
  worldOptions,
  workspaceId,
  persistWorld,
  onSelectImportedWorld,
  onSelectWorld,
  shouldInitializeWorldHome,
  announce,
}: {
  mission: StudioMission;
  worldOptions: MissionWorldOption[];
  workspaceId: string;
  persistWorld: (world: WorkspaceWorldRecord) => boolean;
  onSelectImportedWorld: (world: WorkspaceWorldRecord) => void;
  onSelectWorld: (worldId: string, forceHomeSync?: boolean) => void;
  shouldInitializeWorldHome: boolean;
  announce: (message: string) => void;
}) {
  const selectedAssetId = (
    worldOptions.find((world) => world.id === mission.worldId) ??
    worldOptions.find((world) => world.name === mission.world)
  )?.glbAssetId;
  const selectedWorld =
    worldOptions.find((world) => world.id === mission.worldId) ??
    worldOptions.find((world) => world.name === mission.world);
  const selectedRevision = selectedWorld
    ? worldRevisionFor(
        { ...selectedWorld, status: selectedWorld.status === "Legacy" ? "Draft" : selectedWorld.status },
        mission.worldHome?.worldId === selectedWorld.id ? mission.worldHome.revision : undefined,
      )
    : null;
  const initializedMissionRef = useRef<string | null>(null);
  const worldAsset = useWorldGlbAsset(selectedAssetId);
  const importer = useWorldGlbImport({ workspaceId, persistWorld });
  const onImportWorld = useCallback(
    async (file: File) => {
      const world = await importer.importWorld(file);
      onSelectImportedWorld(world);
      announce(`${world.name} imported and selected.`);
    },
    [announce, importer.importWorld, onSelectImportedWorld],
  );

  useEffect(() => {
    if (!shouldInitializeWorldHome) {
      initializedMissionRef.current = null;
      return;
    }
    if (
      mission.worldType === "2D" ||
      !mission.worldId ||
      mission.worldHome ||
      initializedMissionRef.current === mission.id
    )
      return;
    initializedMissionRef.current = mission.id;
    onSelectWorld(mission.worldId, true);
  }, [mission.id, mission.worldHome, mission.worldId, mission.worldType, onSelectWorld, shouldInitializeWorldHome]);

  const sceneWorld = useMemo(() => {
    const worldTransform = selectedRevision ? worldTransformFromRevision(selectedRevision.params) : undefined;
    return {
      assetId: selectedAssetId,
      worldId: selectedWorld?.id,
      revisionId: selectedRevision ? String(selectedRevision.revision) : undefined,
      transformKey: selectedAssetId ? worldTransformKey({ assetId: selectedAssetId, worldTransform }) : undefined,
      blob: worldAsset.asset?.model ?? null,
      error: worldAsset.error,
      loading: worldAsset.loading,
      worldTransform,
    };
  }, [
    selectedAssetId,
    selectedRevision,
    selectedWorld?.id,
    worldAsset.asset?.model,
    worldAsset.error,
    worldAsset.loading,
  ]);

  return {
    onImportWorld,
    sceneWorld,
  };
}
