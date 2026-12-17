import type { LibraryCardAction } from "@/features/library/cards/library-presentation.tsx";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";

export function getWorldCardActions({
  world,
  processing,
  failed,
  shared,
  onOpen,
  onProgress,
  onRetry,
  onCancel,
  onDuplicate,
  onExport,
  onEdit,
  onSync,
  onShare,
  onDelete,
}: {
  world: WorkspaceWorldRecord;
  processing: boolean;
  failed: boolean;
  shared: boolean;
  onOpen: () => void;
  onProgress: () => void;
  onRetry: () => void;
  onCancel: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onEdit: () => void;
  onSync: () => void;
  onShare: () => void;
  onDelete: () => void;
}): LibraryCardAction[] {
  if (shared) {
    return [
      {
        id: processing || failed ? "progress" : "open",
        label: processing || failed ? "View progress" : "Open",
        group: "primary",
        onSelect: processing || failed ? onProgress : onOpen,
      },
      ...(failed
        ? [
            {
              id: "retry",
              label: "Retry",
              group: "common" as const,
              disabled: true,
              onSelect: onRetry,
            },
          ]
        : []),
      ...(processing
        ? [
            {
              id: "cancel",
              label: "Cancel reconstruction",
              group: "destructive" as const,
              destructive: true,
              disabled: true,
              onSelect: onCancel,
            },
          ]
        : []),
      {
        id: "duplicate",
        label: "Duplicate to My Worlds",
        group: "common",
        disabled: true,
        onSelect: onDuplicate,
      },
      { id: "export", label: "Export", group: "common", onSelect: onExport },
    ];
  }

  if (processing || failed) {
    return [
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
    ];
  }

  return [
    { id: "open", label: "Open", group: "primary", onSelect: onOpen },
    { id: "edit", label: "Edit", group: "primary", onSelect: onEdit },
    ...(world.syncStatus === "synced"
      ? []
      : [
          {
            id: "sync",
            label: "Sync to Workspace",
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
    { id: "export", label: "Export", group: "common", onSelect: onExport },
    {
      id: "delete",
      label: "Delete",
      group: "destructive",
      destructive: true,
      onSelect: onDelete,
    },
  ];
}
