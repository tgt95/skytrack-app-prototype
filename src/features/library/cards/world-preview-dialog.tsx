import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import { DataList, DataListItem, DataListLabel, DataListValue } from "skytrack-ui/data-list";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { formatMegabytes } from "@/shared/file-size";
import { WorldModelViewer } from "./world-model-viewer";

function formatWorldSize(size: number | undefined): string {
  return typeof size === "number" && size > 0 ? formatMegabytes(size, 1000) : "—";
}

export function WorldPreviewDialog({ world, onClose }: { world: WorkspaceWorldRecord | null; onClose: () => void }) {
  if (!world) return null;

  return (
    <Dialog
      open
      onOpenChange={(open: boolean) => {
        if (!open) onClose();
      }}
    >
      <DialogPortal>
        <DialogBackdrop />
        <DialogPopup
          className="ms-world-preview-dialog flex w-[min(calc(100vw-1rem),80rem)] max-w-none sm:max-w-320 max-h-[min(92dvh,52rem)] flex-col overflow-hidden"
          aria-label={`Preview ${world.name}`}
        >
          <DialogHeader>
            <DialogTitle className="heading">{world.name}</DialogTitle>
            <DialogDescription>{`3D reconstruction${world.location ? ` · ${world.location}` : ""}`}</DialogDescription>
          </DialogHeader>
          <div className="ms-world-preview-layout grid min-h-0 grid-cols-[minmax(0,1fr)_25rem] gap-4 overflow-y-auto [@media_(max-width:_48rem)]:grid-cols-1">
            <div className="grid min-w-0 content-start gap-4">
              {world.glbAssetId ? <WorldModelViewer assetId={world.glbAssetId} worldName={world.name} /> : null}
              {!world.glbAssetId ? (
                <div className="flex min-h-72 items-center justify-center rounded-(--radius) border border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                  No reconstruction model is attached to this World.
                </div>
              ) : null}
            </div>
            <aside className="ms-world-preview-details min-w-0 border-l border-border pl-4 [@media_(max-width:_48rem)]:border-l-0 [@media_(max-width:_48rem)]:border-t [@media_(max-width:_48rem)]:border-border [@media_(max-width:_48rem)]:pt-3 [@media_(max-width:_48rem)]:pl-0">
              <div className="h6" id="ms-world-preview-details-heading">
                World details
              </div>
              <DataList
                size="default"
                orientation="vertical"
                className="ms-world-preview-meta mt-3 mb-0 gap-y-3 [&_dd]:mt-0.5 [&_dd]:mb-0 [&_dd]:break-words"
                aria-labelledby="ms-world-preview-details-heading"
              >
                <DataListItem>
                  <DataListLabel>Location</DataListLabel>
                  <DataListValue>{world.location || "Not set"}</DataListValue>
                </DataListItem>
                <DataListItem>
                  <DataListLabel>File</DataListLabel>
                  <DataListValue>{world.glbFileName || "No GLB attached"}</DataListValue>
                </DataListItem>
                <DataListItem>
                  <DataListLabel>File size</DataListLabel>
                  <DataListValue>{formatWorldSize(world.glbFileSize)}</DataListValue>
                </DataListItem>
                <DataListItem>
                  <DataListLabel>Status</DataListLabel>
                  <DataListValue>{world.status}</DataListValue>
                </DataListItem>
                {world.sourceMissionLabel ? (
                  <DataListItem>
                    <DataListLabel>Source mission</DataListLabel>
                    <DataListValue>{world.sourceMissionLabel}</DataListValue>
                  </DataListItem>
                ) : null}
                {world.reconstructionReference ? (
                  <DataListItem>
                    <DataListLabel>Reconstruction</DataListLabel>
                    <DataListValue>{world.reconstructionReference}</DataListValue>
                  </DataListItem>
                ) : null}
              </DataList>
            </aside>
          </div>
          <DialogFooter className="flex-row flex-wrap items-center justify-end">
            <DialogClose className="w-auto flex-[0_0_auto]" size="default">
              Close preview
            </DialogClose>
          </DialogFooter>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
