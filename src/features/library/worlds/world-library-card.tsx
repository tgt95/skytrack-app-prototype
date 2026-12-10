import { Badge } from "skytrack-ui/badge";
import {
  LibraryCardFrame,
  type LibraryCardAction,
} from "../cards/library-presentation.tsx";
import { WorldThumbnail } from "../cards/world-thumbnail";
import {
  formatWorldBytes,
  resolveWorldDetails,
} from "../database/world-management-store";
import type { WorkspaceWorldRecord } from "../database/workspace-resources-store";

export function WorldLibraryCard({
  world: rawWorld,
  shared = false,
  onOpen,
  onEdit,
  onDelete,
  onSync,
  onShare,
  onExport,
  onDuplicate,
  onProgress,
  onRetry,
  onCancel,
}: {
  world: WorkspaceWorldRecord;
  shared?: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSync: () => void;
  onShare: () => void;
  onExport: () => void;
  onDuplicate: () => void;
  onProgress: () => void;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const world = resolveWorldDetails(rawWorld);
  const processing = world.reconstructionJob?.status === "running";
  const failed = world.reconstructionJob?.status === "failed";
  const actions: LibraryCardAction[] =
    processing || failed
      ? [
          {
            id: "progress",
            label: "View progress",
            group: "primary",
            onSelect: onProgress,
          },
          ...(failed
            ? [
                {
                  id: "retry",
                  label: "Retry",
                  group: "common" as const,
                  onSelect: onRetry,
                },
              ]
            : []),
          {
            id: "cancel",
            label: "Cancel reconstruction",
            group: "destructive",
            destructive: true,
            onSelect: onCancel,
          },
        ]
      : shared
        ? [
            {
              id: "open",
              label: "Open detail",
              group: "primary",
              onSelect: onOpen,
            },
            {
              id: "duplicate",
              label: "Duplicate to My Worlds",
              group: "common",
              onSelect: onDuplicate,
            },
            {
              id: "export",
              label: "Export",
              group: "common",
              onSelect: onExport,
            },
          ]
        : [
            {
              id: "open",
              label: "Open detail",
              group: "primary",
              onSelect: onOpen,
            },
            {
              id: "edit",
              label: "Edit world",
              group: "primary",
              onSelect: onEdit,
            },
            ...(world.syncStatus === "synced"
              ? []
              : [
                  {
                    id: "sync",
                    label: "Sync to cloud",
                    group: "common" as const,
                    onSelect: onSync,
                  },
                ]),
            ...(!world.sharedToWorkspace && world.syncStatus === "synced"
              ? [
                  {
                    id: "share",
                    label: "Share to Workspace",
                    group: "common" as const,
                    onSelect: onShare,
                  },
                ]
              : []),
            {
              id: "export",
              label: "Export",
              group: "common",
              onSelect: onExport,
            },
            {
              id: "delete",
              label: "Delete",
              group: "destructive",
              destructive: true,
              onSelect: onDelete,
            },
          ];
  const lane = (
    { glb: "GLB", video: "Video", images: "Images", bundled: "Sample" } as const
  )[world.lane ?? "bundled"];
  const sync = processing
    ? "Processing"
    : failed
      ? "Failed"
      : world.syncStatus === "synced"
        ? "Synced"
        : world.syncStatus === "failed"
          ? "Sync failed"
          : "Local only";
  const size = world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0;
  return (
    <LibraryCardFrame
      label={world.name}
      className="min-h-52"
      testId={`ms-lib-world-${world.id}`}
      actions={actions}
      onOpen={processing || failed ? onProgress : onOpen}
    >
      <WorldThumbnail
        assetId={world.glbAssetId}
        worldName={world.name}
        onPreview={processing || failed ? onProgress : onOpen}
      />
      <span className="flex flex-1 flex-col gap-2 p-3">
        <span className="flex items-center justify-between gap-2">
          <strong className="truncate text-sm">{world.name}</strong>
          <Badge count={lane} variant="subtle" size="sm" />
        </span>
        <span className="flex items-center justify-between text-xs text-muted-foreground">
          <code>{world.worldCode}</code>
          <span>
            {processing
              ? `${world.reconstructionJob?.overallProgress ?? 0}%`
              : formatWorldBytes(size)}
          </span>
        </span>
        <span className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{world.weight} weight</span>
          <span className="flex items-center gap-1">
            {world.sharedToWorkspace ? (
              <Badge count="Shared" status="success" size="sm" />
            ) : null}
            <Badge
              count={sync}
              status={
                failed ? "error" : processing ? "processing" : "default"
              }
              variant="subtle"
              size="sm"
            />
          </span>
        </span>
      </span>
    </LibraryCardFrame>
  );
}
