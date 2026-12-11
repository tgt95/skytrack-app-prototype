import { useState } from "react";
import type { WorkspaceWorldRecord } from "../database/workspace-resources-store";
import type { WorldRouteView } from "../router";
import {
  SHARED_WORKSPACE_WORLDS,
  duplicateSharedWorldRecord,
} from "../database/world-management-store";
import { WorldReconstructProgressPage } from "./world-reconstruct-progress-page";
import { WorldDetailPage } from "./world-detail-page";
import { WorldEditPage } from "./world-edit-page";

export function WorldRouteDestination({
  worldView,
  worlds,
  workspaceId,
  currentUserName,
  persistWorld,
  onNavigate,
  onBackToLibrary,
  badSpawn,
  shared,
}: {
  worldView: WorldRouteView;
  worlds: WorkspaceWorldRecord[];
  workspaceId: string;
  currentUserName: string;
  persistWorld: (
    world: WorkspaceWorldRecord,
    mode: "create" | "edit",
  ) => boolean;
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
        onNavigate={(mode) =>
          mode === "library"
            ? onBackToLibrary()
            : onNavigate(activeWorld.id, mode)
        }
      />
    );
  }

  if (worldView.mode === "detail") {
    return (
      <WorldDetailPage
        world={activeWorld}
        worlds={worlds}
        shared={shared}
        persist={update}
        onNavigate={(mode) => {
          if (mode === "library") onBackToLibrary();
          else {
            setSelectedRevision(undefined);
            onNavigate(activeWorld.id, "edit");
          }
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
    <WorldEditPage
      world={activeWorld}
      key={`${activeWorld.id}:${selectedRevision ?? "active"}`}
      persist={(next) => persistWorld(next, "edit")}
      initialStep={worldView.step}
      revision={selectedRevision}
      badSpawn={badSpawn}
      onNavigate={(mode) =>
        mode === "library"
          ? onBackToLibrary()
          : onNavigate(activeWorld.id, "detail")
      }
    />
  );
}
