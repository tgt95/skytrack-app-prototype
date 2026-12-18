import { useState } from "react";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { WorldRouteView } from "@/features/library/router";
import type { WorkbenchTopBarAccount } from "@/ui/layout/workbench-chrome";
import { WorldReconstructProgressPage } from "./world-reconstruct-progress-page";
import { WorldCalibrationWorkspace, type WorldMissionUse } from "./world-calibration-workspace";

export function WorldRouteDestination({
  worldView,
  worlds,
  missions,
  account,
  persistWorld,
  onDeleteWorld,
  onOpenMission,
  onOpenProject,
  onNavigate,
  onBackToLibrary,
  badSpawn,
  readOnly,
}: {
  worldView: WorldRouteView;
  worlds: WorkspaceWorldRecord[];
  missions: WorldMissionUse[];
  account?: WorkbenchTopBarAccount;
  persistWorld: (world: WorkspaceWorldRecord, mode: "create" | "edit") => boolean;
  onDeleteWorld?: (worldId: string) => boolean | void;
  onOpenMission?: (mission: WorldMissionUse) => void;
  onOpenProject?: (projectId: string) => void;
  onNavigate: (worldId: string, mode: WorldRouteView["mode"]) => void;
  onBackToLibrary: () => void;
  badSpawn: boolean;
  readOnly: boolean;
}) {
  const [selectedRevision, setSelectedRevision] = useState<number>();
  const activeWorld = worlds.find((world) => world.id === worldView.worldId) ?? null;

  if (!activeWorld) return null;

  const update = (world: WorkspaceWorldRecord) =>
    persistWorld({ ...world, updatedAt: new Date().toISOString() }, "edit");
  if (worldView.mode === "reconstruct") {
    return (
      <WorldReconstructProgressPage
        world={activeWorld}
        onSave={update}
        readOnly={readOnly}
        autoTick={false}
        onNavigate={(mode) => (mode === "library" ? onBackToLibrary() : onNavigate(activeWorld.id, mode))}
      />
    );
  }

  return (
    <WorldCalibrationWorkspace
      world={activeWorld}
      worlds={worlds}
      missions={missions}
      account={account}
      key={`${activeWorld.id}:${selectedRevision ?? "active"}:${readOnly ? "readonly" : "editable"}`}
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
      readOnly={readOnly}
      onBackToLibrary={onBackToLibrary}
      onSaved={() => setSelectedRevision(undefined)}
      onOpenRevision={(revision) => {
        setSelectedRevision(revision);
        onNavigate(activeWorld.id, "edit");
      }}
    />
  );
}
