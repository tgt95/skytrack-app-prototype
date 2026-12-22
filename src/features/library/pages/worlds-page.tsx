import { FolderOpenIcon, PlusIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { WorldPreviewDialog } from "@/features/library/cards/world-preview-dialog";
import { WorldThumbnail } from "@/features/library/cards/world-thumbnail";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import {
  ContentCardGrid,
  ContentEmptyState,
  ContentPageHeader,
  ContentPageLayout,
} from "@/ui/layout/content-page-layout";
import { LibraryCardFrame } from "@/features/library/cards/library-presentation.tsx";
import { formatMegabytes } from "@/shared/file-size";

function worldSourceSummary(world: WorkspaceWorldRecord): string {
  if (world.sourceType === "mission") {
    if (world.sourceMissionLabel) return `Source 2D mission · ${world.sourceMissionLabel}`;
    return world.sourceMissionId ? "Photogrammetry mission" : "";
  }
  if (world.sourceType === "flight-reference") {
    return world.sourceFlightReference ? `Flight reference · ${world.sourceFlightReference}` : "";
  }
  return "";
}

function worldReconstructionSummary(world: WorkspaceWorldRecord): string {
  return world.reconstructionReference.trim() ? `Reconstruction · ${world.reconstructionReference}` : "";
}

export function WorldsPage({
  workspaceName,
  worlds,
  onCreate,
  onEdit,
  onDelete,
}: {
  workspaceName: string;
  worlds: WorkspaceWorldRecord[];
  onCreate: () => void;
  onEdit: (world: WorkspaceWorldRecord) => void;
  onDelete: (worldId: string) => void;
}) {
  const [selectedWorld, setSelectedWorld] = useState<WorkspaceWorldRecord | null>(null);

  return (
    <ContentPageLayout
      titleId="ms-lib-worlds-title"
      header={
        <ContentPageHeader
          title="Worlds"
          titleId="ms-lib-worlds-title"
          actions={
            <div className="inline-flex items-center justify-end gap-2 shrink-0">
              <Button size="default" variant="default" onClick={onCreate}>
                <PlusIcon aria-hidden="true" /> Add World
              </Button>
            </div>
          }
        />
      }
    >
      <ContentCardGrid ariaLabel={`${workspaceName} Worlds`}>
        {worlds.map((world) => (
          <LibraryCardFrame
            key={world.id}
            label={world.name}
            className="ms-lib-resource-card min-h-39"
            testId={`ms-lib-world-${world.id}`}
            onOpen={() => setSelectedWorld(world)}
            actions={[
              {
                id: "edit",
                label: "Edit",
                group: "primary",
                onSelect: () => onEdit(world),
              },
              {
                id: "delete",
                label: "Delete",
                group: "destructive",
                destructive: true,
                onSelect: () => onDelete(world.id),
              },
            ]}
            thumbnail={
              <WorldThumbnail
                assetId={world.glbAssetId}
                worldName={world.name}
                onPreview={() => setSelectedWorld(world)}
              />
            }
            title={world.name}
            metadataClassName="ms-lib-card-metadata flex flex-col gap-1 text-xs text-muted-foreground leading-[1.5]"
            metadata={
              <>
                <span className="text-xs text-muted-foreground leading-[1.5]">
                  {`3D reconstruction · ${world.location && world.location !== "Sample terrain" ? world.location : "Survey data"}`}
                </span>
                {world.glbFileName ? (
                  <span className="text-xs text-muted-foreground leading-[1.5]">
                    {world.glbFileName}
                    {world.glbFileSize ? ` · ${formatMegabytes(world.glbFileSize, 1000)}` : ""}
                  </span>
                ) : null}
                {world.status !== "Sample" ? (
                  <Badge count={world.status} variant="subtle" size="sm" className="self-start rounded-(--radius)" />
                ) : null}
                {worldSourceSummary(world) ? (
                  <span className="text-sm text-muted-foreground">{worldSourceSummary(world)}</span>
                ) : null}
                {worldReconstructionSummary(world) ? (
                  <span className="text-sm text-muted-foreground">{worldReconstructionSummary(world)}</span>
                ) : null}
              </>
            }
          />
        ))}
      </ContentCardGrid>
      {worlds.length === 0 ? (
        <ContentEmptyState
          media={<FolderOpenIcon />}
          title="No Worlds yet"
          description="Add a 3D reconstruction to this Workspace."
        />
      ) : null}
      <WorldPreviewDialog world={selectedWorld} onClose={() => setSelectedWorld(null)} />
    </ContentPageLayout>
  );
}
