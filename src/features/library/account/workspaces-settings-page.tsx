import { useMemo, useState, type FormEvent } from "react";
import { CaretLeftIcon, CaretRightIcon, PencilSimpleIcon, PlusIcon } from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import { Button } from "skytrack-ui/button";
import { DataTable, type DataTableColumnDef, type DataTableRenderProps } from "skytrack-ui/data-table";
import {
  Dialog,
  DialogBackdrop,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import { FieldControl, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Search } from "skytrack-ui/search";
import { Switch } from "skytrack-ui/switch";
import {
  createWorkspace,
  updateWorkspaceActivation,
  updateWorkspaceName,
  WORKSPACES,
  type WorkspaceDefinition,
} from "@/features/library/workspace/workspace-data";
import { readWorkspaceMembers } from "@/features/library/workspace/workspace-members";
import type { AccountProfile } from "@/features/library/account/account-menu-state";
import { DEFAULT_ACCOUNT_AVATAR } from "@/shared/account-identity";
import { getNameInitials } from "@/shared/name-initials";
import { resolvePublicAssetUrl } from "@/shared/public-asset-url";
import { ContentPageLayout } from "@/ui/layout/content-page-layout";
import { PageHeader } from "skytrack-ui/page-header";

type WorkspaceRow = {
  id: string;
  workspace: WorkspaceDefinition;
  name: string;
  ownerName: string;
  ownerEmail: string;
  ownerIsCurrentUser: boolean;
  memberCount: number;
  activation: string;
};

type WorkspaceDialog = { mode: "create" } | { mode: "rename"; workspace: WorkspaceDefinition } | null;

function WorkspaceSearchToolbar({
  table,
  onCreate,
}: {
  table: DataTableRenderProps<WorkspaceRow>["table"];
  onCreate: () => void;
}) {
  return (
    <div className="flex w-full flex-col justify-between gap-3 md:flex-row md:items-center">
      <Search
        aria-label="Search workspaces"
        placeholder="Search"
        value={String(table.state.globalFilter ?? "")}
        onValueChange={(value) => table.setGlobalFilter(value)}
        className="w-full min-w-0 md:max-w-70"
      />
      <Button type="button" onClick={onCreate} data-testid="ms-workspaces-create">
        <PlusIcon aria-hidden="true" />
        Workspace
      </Button>
    </div>
  );
}

function WorkspacePagination({ table, rowCount, firstRow, lastRow }: DataTableRenderProps<WorkspaceRow>) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
      <span className="text-sm text-muted-foreground">
        Showing {rowCount === 0 ? 0 : firstRow}–{lastRow} of {rowCount} rows
      </span>
      <div className="flex items-center gap-3">
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          Page {Math.min(table.state.pagination.pageIndex + 1, Math.max(table.getPageCount(), 1))} of{" "}
          {Math.max(table.getPageCount(), 1)}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Previous page"
          disabled={!table.getCanPreviousPage()}
          onClick={() => table.previousPage()}
        >
          <CaretLeftIcon aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Next page"
          disabled={!table.getCanNextPage()}
          onClick={() => table.nextPage()}
        >
          <CaretRightIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export default function WorkspacesSettingsPage({
  profile,
  onAnnounce,
}: {
  profile: AccountProfile;
  onAnnounce: (message: string) => void;
}) {
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<WorkspaceDialog>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const rows = useMemo<WorkspaceRow[]>(
    () =>
      WORKSPACES.filter((workspace) => workspace.role === "Admin").map((workspace) => ({
        id: workspace.id,
        workspace,
        name: workspace.name,
        ownerName: workspace.owner?.name ?? profile.name,
        ownerEmail: workspace.owner?.email ?? profile.email,
        ownerIsCurrentUser: (workspace.owner?.email ?? profile.email).toLowerCase() === profile.email.toLowerCase(),
        memberCount: readWorkspaceMembers(workspace.id, profile, workspace.role, workspace.owner?.email).length,
        activation: workspace.activated ? "Activated" : "Inactive",
      })),
    [profile, revision],
  );

  const columns = useMemo<DataTableColumnDef<WorkspaceRow>[]>(
    () => [
      { accessorKey: "name", header: "Name" },
      {
        id: "owner",
        accessorFn: (row) => `${row.ownerName} ${row.ownerEmail}`,
        header: "Owner",
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-2">
            <Avatar size="sm" aria-hidden="true">
              {row.original.ownerIsCurrentUser ? (
                <AvatarImage src={resolvePublicAssetUrl(profile.avatarSrc ?? DEFAULT_ACCOUNT_AVATAR)} alt="" />
              ) : null}
              <AvatarFallback>{getNameInitials(row.original.ownerName, 1)}</AvatarFallback>
            </Avatar>
            <span className="truncate">
              {row.original.ownerEmail}
              {row.original.ownerIsCurrentUser ? " (You)" : ""}
            </span>
          </div>
        ),
      },
      { accessorKey: "memberCount", header: "Members", meta: { align: "center" } },
      {
        accessorKey: "activation",
        header: "Activated",
        cell: ({ row }) => (
          <Switch
            checked={row.original.workspace.activated}
            aria-label={`Activate ${row.original.name}`}
            data-testid={`ms-workspace-activation-${row.original.id}`}
            onCheckedChange={(activated) => {
              try {
                updateWorkspaceActivation(row.original.id, activated, row.original.workspace.role);
                setRevision((current) => current + 1);
                onAnnounce(`${row.original.name} ${activated ? "activated" : "deactivated"}.`);
              } catch (error) {
                onAnnounce(error instanceof Error ? error.message : "Workspace activation could not be changed.");
              }
            }}
          />
        ),
        meta: { align: "center", width: 130 },
      },
      {
        id: "actions",
        header: "Action(s)",
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={`Edit ${row.original.name}`}
            title={`Edit ${row.original.name}`}
            data-testid={`ms-workspace-edit-${row.original.id}`}
            onClick={() => {
              setWorkspaceName(row.original.name);
              setFormError(null);
              setDialog({ mode: "rename", workspace: row.original.workspace });
            }}
          >
            <PencilSimpleIcon aria-hidden="true" />
          </Button>
        ),
        meta: { align: "center", width: 100 },
      },
    ],
    [onAnnounce, profile],
  );

  const closeDialog = () => {
    setDialog(null);
    setWorkspaceName("");
    setFormError(null);
  };

  const submitWorkspace = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      if (dialog?.mode === "create") {
        const created = createWorkspace(workspaceName);
        setRevision((current) => current + 1);
        onAnnounce(`${created.name} created.`);
      } else if (dialog?.mode === "rename") {
        const updated = updateWorkspaceName(dialog.workspace.id, workspaceName, dialog.workspace.role);
        setRevision((current) => current + 1);
        onAnnounce(`${dialog.workspace.name} renamed to ${updated.name}.`);
      }
      closeDialog();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Workspace could not be saved. Try again.");
    }
  };

  const dialogTitle = dialog?.mode === "rename" ? "Edit workspace" : "Create workspace";

  return (
    <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain" data-testid="ms-workspaces-page">
      <ContentPageLayout
        titleId="ms-workspaces-page-title"
        header={
          <PageHeader
            className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 p-6"
            data-testid="ms-lib-page-header-row"
            title={
              <span id="ms-workspaces-page-title" data-testid="ms-lib-page-header-copy">
                Workspaces
              </span>
            }
          />
        }
      >
        <div className="mx-auto w-full min-w-0 max-w-[1600px]" data-testid="ms-workspaces-table">
          <DataTable
            columns={columns}
            data={rows}
            getRowId={(row) => row.id}
            pageSize={10}
            size="lg"
            searchPlaceholder="Search workspaces"
            emptyMessage="No workspaces found."
            showRowCount={false}
            renderSearch={({ table }) => (
              <WorkspaceSearchToolbar
                table={table}
                onCreate={() => {
                  setWorkspaceName("");
                  setFormError(null);
                  setDialog({ mode: "create" });
                }}
              />
            )}
            renderColumnVisibility={() => null}
            renderPagination={(props) => <WorkspacePagination {...props} />}
            tableContainerClassName="max-h-[calc(100dvh-16rem)]"
          />
        </div>
      </ContentPageLayout>

      <Dialog open={dialog !== null} onOpenChange={(open) => (!open ? closeDialog() : undefined)}>
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup aria-label={dialogTitle} data-testid="ms-workspace-dialog">
            <DialogHeader>
              <DialogTitle>{dialogTitle}</DialogTitle>
            </DialogHeader>
            <form className="flex flex-col gap-5" onSubmit={submitWorkspace}>
              <FieldRoot name="workspace-name" className="flex flex-col gap-1.5">
                <FieldLabel>Workspace name</FieldLabel>
                <FieldControl
                  aria-label="Workspace name"
                  autoFocus
                  maxLength={80}
                  required
                  value={workspaceName}
                  onValueChange={setWorkspaceName}
                  className="h-10 rounded-(--radius) border border-input bg-background px-3 text-foreground"
                />
              </FieldRoot>
              {formError ? (
                <p className="m-0 text-sm text-destructive" role="alert">
                  {formError}
                </p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="secondary" onClick={closeDialog}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!workspaceName.trim()}>
                  {dialog?.mode === "rename" ? "Save changes" : "Create workspace"}
                </Button>
              </DialogFooter>
            </form>
          </DialogPopup>
        </DialogPortal>
      </Dialog>
    </main>
  );
}
