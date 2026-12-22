import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CaretLeftIcon, CaretRightIcon, TrashIcon, UserPlusIcon } from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPortal,
  AlertDialogPopup,
  AlertDialogTitle,
} from "skytrack-ui/alert-dialog";
import { Badge } from "skytrack-ui/badge";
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
import {
  Select,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectTrigger,
  SelectValue,
} from "skytrack-ui/select";
import type { AccountProfile } from "@/features/library/account/account-menu-state";
import type { WorkspaceDefinition } from "@/features/library/workspace/workspace-data";
import {
  addWorkspaceMember,
  readWorkspaceMembers,
  removeWorkspaceMember,
  updateWorkspaceMemberRole,
  type WorkspaceMember,
  type WorkspaceMemberRole,
} from "@/features/library/workspace/workspace-members";
import { DEFAULT_ACCOUNT_AVATAR } from "@/shared/account-identity";
import { getNameInitials } from "@/shared/name-initials";
import { resolvePublicAssetUrl } from "@/shared/public-asset-url";
import { ContentPageLayout } from "@/ui/layout/content-page-layout";
import { PageHeader } from "skytrack-ui/page-header";

type MemberRow = WorkspaceMember & { joinedLabel: string };
type EditableMemberRole = Exclude<WorkspaceMemberRole, "Owner">;

const EDITABLE_ROLES = [
  { value: "Admin" as const, label: "Admin" },
  { value: "Member" as const, label: "Member" },
];
const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Ho_Chi_Minh",
  month: "short",
  day: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function joinedAtLabel(joinedAt: string | null): string {
  if (!joinedAt) return "—";
  const parts = Object.fromEntries(
    DATE_FORMATTER.formatToParts(new Date(joinedAt)).map((part) => [part.type, part.value]),
  );
  return `${parts.month} ${parts.day}, ${parts.year} - ${parts.hour}:${parts.minute}`;
}

function MemberSearchToolbar({
  table,
  canManage,
  onAdd,
}: {
  table: DataTableRenderProps<MemberRow>["table"];
  canManage: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="flex w-full flex-col justify-between gap-3 md:flex-row md:items-center">
      <Search
        aria-label="Search members"
        placeholder="Search"
        value={String(table.state.globalFilter ?? "")}
        onValueChange={(value) => table.setGlobalFilter(value)}
        className="w-full min-w-0 md:max-w-70"
      />
      {canManage ? (
        <Button type="button" onClick={onAdd} data-testid="ms-members-add">
          <UserPlusIcon aria-hidden="true" />
          Member
        </Button>
      ) : null}
    </div>
  );
}

function MemberPagination({ table, rowCount, firstRow, lastRow }: DataTableRenderProps<MemberRow>) {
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

function RoleSelect({ member, onChange }: { member: WorkspaceMember; onChange: (role: EditableMemberRole) => void }) {
  if (member.role === "Owner" || member.isCurrentUser) {
    return <span className="px-3">{member.role}</span>;
  }

  return (
    <Select<EditableMemberRole>
      value={member.role}
      items={EDITABLE_ROLES}
      aria-label={`Role for ${member.name}`}
      onValueChange={(value) => {
        if (value === "Admin" || value === "Member") onChange(value);
      }}
    >
      <SelectTrigger size="default" className="w-32 justify-between" data-testid={`ms-member-role-${member.id}`}>
        <SelectValue>{member.role}</SelectValue>
        <SelectIcon />
      </SelectTrigger>
      <SelectPortal>
        <SelectPositioner side="bottom" align="start" sideOffset={4} className="z-[2147483647]">
          <SelectPopup>
            <SelectList>
              {EDITABLE_ROLES.map((role) => (
                <SelectItem key={role.value} value={role.value}>
                  <SelectItemIndicator />
                  <SelectItemText>{role.label}</SelectItemText>
                </SelectItem>
              ))}
            </SelectList>
          </SelectPopup>
        </SelectPositioner>
      </SelectPortal>
    </Select>
  );
}

export default function MembersSettingsPage({
  profile,
  activeWorkspace,
  onAnnounce,
}: {
  profile: AccountProfile;
  activeWorkspace: WorkspaceDefinition;
  onAnnounce: (message: string) => void;
}) {
  const canManage = activeWorkspace.role === "Admin";
  const [members, setMembers] = useState(() =>
    readWorkspaceMembers(activeWorkspace.id, profile, activeWorkspace.role, activeWorkspace.owner?.email),
  );
  const [addOpen, setAddOpen] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<WorkspaceMember | null>(null);

  useEffect(() => {
    setMembers(readWorkspaceMembers(activeWorkspace.id, profile, activeWorkspace.role, activeWorkspace.owner?.email));
  }, [activeWorkspace.id, activeWorkspace.owner?.email, activeWorkspace.role, profile]);

  const rows = useMemo<MemberRow[]>(
    () => members.map((member) => ({ ...member, joinedLabel: joinedAtLabel(member.joinedAt) })),
    [members],
  );

  const columns = useMemo<DataTableColumnDef<MemberRow>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-2">
            <Avatar size="sm" aria-hidden="true">
              {row.original.isCurrentUser && profile.avatarSrc ? (
                <AvatarImage src={resolvePublicAssetUrl(profile.avatarSrc ?? DEFAULT_ACCOUNT_AVATAR)} alt="" />
              ) : null}
              <AvatarFallback>{getNameInitials(row.original.name, 1)}</AvatarFallback>
            </Avatar>
            <span className="truncate">
              {row.original.name}
              {row.original.isCurrentUser ? " (You)" : ""}
            </span>
          </div>
        ),
      },
      { accessorKey: "email", header: "Email" },
      {
        accessorKey: "role",
        header: "Role",
        cell: ({ row }) =>
          canManage ? (
            <RoleSelect
              member={row.original}
              onChange={(role) => {
                try {
                  setMembers(
                    updateWorkspaceMemberRole(activeWorkspace.id, activeWorkspace.role, members, row.original.id, role),
                  );
                  onAnnounce(`${row.original.name} is now ${role}.`);
                } catch (error) {
                  onAnnounce(error instanceof Error ? error.message : "Member role could not be changed.");
                }
              }}
            />
          ) : (
            <span>{row.original.role}</span>
          ),
        meta: { width: 155 },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge
            count={row.original.status.toUpperCase()}
            status={row.original.status === "Active" ? "success" : "warning"}
            variant="default"
            className="rounded-(--radius)"
          />
        ),
        meta: { width: 120 },
      },
      { accessorKey: "joinedLabel", header: "Joined", meta: { width: 205 } },
      {
        id: "actions",
        header: "Action(s)",
        enableSorting: false,
        cell: ({ row }) =>
          canManage && !row.original.isCurrentUser && row.original.role !== "Owner" ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`Remove ${row.original.name}`}
              title={`Remove ${row.original.name}`}
              data-testid={`ms-member-remove-${row.original.id}`}
              onClick={() => setMemberToRemove(row.original)}
              className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <TrashIcon aria-hidden="true" />
            </Button>
          ) : (
            <span aria-hidden="true" className="text-muted-foreground">
              —
            </span>
          ),
        meta: { align: "center", width: 110 },
      },
    ],
    [activeWorkspace, canManage, members, onAnnounce, profile],
  );

  const closeAddDialog = () => {
    setAddOpen(false);
    setMemberName("");
    setMemberEmail("");
    setFormError(null);
  };

  const submitMember = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage) return;
    const newMember: WorkspaceMember = {
      id: `member-${Date.now().toString(36)}`,
      name: memberName.trim(),
      email: memberEmail.trim(),
      role: "Member",
      status: "Pending",
      joinedAt: null,
    };
    try {
      setMembers(addWorkspaceMember(activeWorkspace.id, activeWorkspace.role, members, newMember));
      onAnnounce(`${newMember.name} added to ${activeWorkspace.name}.`);
      closeAddDialog();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Member could not be added. Try again.");
    }
  };

  const confirmRemoveMember = () => {
    if (!memberToRemove || !canManage) return;
    try {
      setMembers(removeWorkspaceMember(activeWorkspace.id, activeWorkspace.role, members, memberToRemove.id));
      onAnnounce(`${memberToRemove.name} removed from ${activeWorkspace.name}.`);
      setMemberToRemove(null);
    } catch (error) {
      onAnnounce(error instanceof Error ? error.message : "Member could not be removed.");
    }
  };

  return (
    <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain" data-testid="ms-members-page">
      <ContentPageLayout
        titleId="ms-members-page-title"
        header={
          <PageHeader
            className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 p-6"
            data-testid="ms-lib-page-header-row"
            title={
              <span id="ms-members-page-title" data-testid="ms-lib-page-header-copy">
                Members
              </span>
            }
          />
        }
      >
        <div className="mx-auto w-full min-w-0 max-w-[1600px]">
          {!canManage ? (
            <p className="mb-4 text-sm text-muted-foreground" data-testid="ms-members-read-only">
              You can view members in this workspace. Only workspace admins can manage roles.
            </p>
          ) : null}
          <DataTable
            columns={columns}
            data={rows}
            getRowId={(row) => row.id}
            pageSize={10}
            size="lg"
            searchPlaceholder="Search members"
            emptyMessage="No members found."
            showRowCount={false}
            renderSearch={({ table }) => (
              <MemberSearchToolbar
                table={table}
                canManage={canManage}
                onAdd={() => {
                  if (!canManage) return;
                  setMemberName("");
                  setMemberEmail("");
                  setFormError(null);
                  setAddOpen(true);
                }}
              />
            )}
            renderColumnVisibility={() => null}
            renderPagination={(props) => <MemberPagination {...props} />}
            tableContainerClassName="max-h-[calc(100dvh-16rem)]"
          />
        </div>
      </ContentPageLayout>

      <Dialog open={addOpen && canManage} onOpenChange={(open) => (!open ? closeAddDialog() : undefined)}>
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup aria-label="Add member" data-testid="ms-member-add-dialog">
            <DialogHeader>
              <DialogTitle>Add member</DialogTitle>
            </DialogHeader>
            <form className="flex flex-col gap-5" onSubmit={submitMember}>
              <FieldRoot name="member-name" className="flex flex-col gap-1.5">
                <FieldLabel>Name</FieldLabel>
                <FieldControl
                  aria-label="Name"
                  autoFocus
                  maxLength={80}
                  required
                  value={memberName}
                  onValueChange={setMemberName}
                  className="h-10 rounded-(--radius) border border-input bg-background px-3 text-foreground"
                />
              </FieldRoot>
              <FieldRoot name="member-email" className="flex flex-col gap-1.5">
                <FieldLabel>Email</FieldLabel>
                <FieldControl
                  aria-label="Email"
                  type="email"
                  required
                  value={memberEmail}
                  onValueChange={setMemberEmail}
                  className="h-10 rounded-(--radius) border border-input bg-background px-3 text-foreground"
                />
              </FieldRoot>
              {formError ? (
                <p className="m-0 text-sm text-destructive" role="alert">
                  {formError}
                </p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="secondary" onClick={closeAddDialog}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!memberName.trim() || !memberEmail.trim()}>
                  Add member
                </Button>
              </DialogFooter>
            </form>
          </DialogPopup>
        </DialogPortal>
      </Dialog>

      <AlertDialog
        open={memberToRemove !== null && canManage}
        onOpenChange={(open) => (!open ? setMemberToRemove(null) : undefined)}
      >
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup data-testid="ms-member-remove-dialog">
            <AlertDialogHeader>
              <AlertDialogTitle>Remove member?</AlertDialogTitle>
              <AlertDialogDescription>
                Remove {memberToRemove?.name} from {activeWorkspace.name}?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogClose variant="secondary" onClick={() => setMemberToRemove(null)}>
                Cancel
              </AlertDialogClose>
              <Button type="button" variant="destructive" onClick={confirmRemoveMember}>
                Remove member
              </Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
    </main>
  );
}
