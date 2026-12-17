import { useState } from "react";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { WorldRouteView } from "@/features/library/router";
import type { WorkbenchTopBarAccount } from "@/ui/layout/workbench-chrome";
import {
  SHARED_WORKSPACE_WORLDS,
  duplicateSharedWorldRecord,
} from "@/features/library/database/world-management-store";
import { WorldReconstructProgressPage } from "./world-reconstruct-progress-page";
import { WorldDetailPage } from "./world-detail-page";
import { WorldCalibrationWorkspace, type WorldMissionUse } from "./world-calibration-workspace";

export function WorldRouteDestination({
  worldView,
  worlds,
  workspaceId,
  currentUserName,
  missions,
  account,
  persistWorld,
  onDeleteWorld,
  onOpenMission,
  onOpenProject,
  onNavigate,
  onBackToLibrary,
  badSpawn,
  shared,
}: {
  worldView: WorldRouteView;
  worlds: WorkspaceWorldRecord[];
  workspaceId: string;
  currentUserName: string;
  missions: WorldMissionUse[];
  account?: WorkbenchTopBarAccount;
  persistWorld: (world: WorkspaceWorldRecord, mode: "create" | "edit") => boolean;
  onDeleteWorld?: (worldId: string) => boolean | void;
  onOpenMission?: (mission: WorldMissionUse) => void;
  onOpenProject?: (projectId: string) => void;
  onNavigate: (worldId: string, mode: WorldRouteView["mode"]) => void;
  onBackToLibrary: () => void;
  badSpawn: boolean;
  shared: boolean;
}) {
  const [selectedRevision, setSelectedRevision] = useState<number>();
  const activeWorld =
    worlds.find((world) => world.id === worldView.worldId) ??
    SHARED_WORKSPACE_WORLDS.find((world) => world.id === worldView.worldId) ??
    null;

  if (!activeWorld) return null;

  const update = (world: WorkspaceWorldRecord) =>
    persistWorld({ ...world, updatedAt: new Date().toISOString() }, "edit");
  if (worldView.mode === "reconstruct") {
    return (
      <WorldReconstructProgressPage
        world={activeWorld}
        onSave={update}
        onNavigate={(mode) => (mode === "library" ? onBackToLibrary() : onNavigate(activeWorld.id, mode))}
      />
    );
  }

  if (shared) {
    return (
      <WorldDetailPage
        world={activeWorld}
        worlds={worlds}
        shared={shared}
        account={account}
        persist={update}
        onNavigate={(mode) => {
          if (mode === "library") onBackToLibrary();
          else onNavigate(activeWorld.id, "edit");
        }}
        onOpenRevision={(revision) => {
          setSelectedRevision(revision);
          onNavigate(activeWorld.id, "edit");
        }}
        onDuplicate={() => {
          const copy = duplicateSharedWorldRecord(
            activeWorld,
            workspaceId,
            currentUserName,
            `world-${crypto.randomUUID()}`,
          );
          if (persistWorld(copy, "create")) onNavigate(copy.id, "detail");
        }}
      />
    );
  }

  return (
    <WorldCalibrationWorkspace
      world={activeWorld}
      worlds={worlds}
      missions={missions}
      account={account}
      key={`${activeWorld.id}:${selectedRevision ?? "active"}`}
      persist={(next) => persistWorld(next, "edit")}
      onDeleteWorld={onDeleteWorld}
      onOpenMission={onOpenMission}
      onOpenProject={onOpenProject}
      initialStep={
        worldView.mode === "detail"
          ? "overview"
          : worldView.step === "preview"
            ? "overview"
            : (worldView.step ?? "ground")
      }
      revision={selectedRevision}
      badSpawn={badSpawn}
      onBackToLibrary={onBackToLibrary}
      onSaved={() => setSelectedRevision(undefined)}
      onOpenRevision={(revision) => {
        setSelectedRevision(revision);
        onNavigate(activeWorld.id, "edit");
      }}
    />
  );
}
