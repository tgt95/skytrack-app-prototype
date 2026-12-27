import type { FormEvent } from "react";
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
import { Button } from "skytrack-ui/button";
import { AppSelect } from "@/ui/components/app-select";

type EditableMemberRole = "Admin" | "Member";

const ROLE_OPTIONS: ReadonlyArray<{ value: EditableMemberRole; label: string }> = [
  { value: "Admin", label: "Admin" },
  { value: "Member", label: "Member" },
];

export function AddMemberDialog({
  open,
  name,
  email,
  role,
  error,
  onNameChange,
  onEmailChange,
  onRoleChange,
  onClose,
  onOpen,
  onSubmit,
}: {
  open: boolean;
  name: string;
  email: string;
  role: EditableMemberRole;
  error: string | null;
  onNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onRoleChange: (value: EditableMemberRole) => void;
  onClose: () => void;
  onOpen: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? onOpen() : onClose())}>
      <DialogPortal>
        <DialogBackdrop />
        <DialogPopup aria-label="Add member" data-testid="ms-member-add-dialog">
          <DialogHeader>
            <DialogTitle>Add member</DialogTitle>
          </DialogHeader>
          <form className="flex flex-col gap-5" onSubmit={onSubmit}>
            <FieldRoot name="member-name" className="flex flex-col gap-1.5">
              <FieldLabel>Name</FieldLabel>
              <FieldControl
                aria-label="Name"
                autoFocus
                maxLength={80}
                required
                value={name}
                onValueChange={onNameChange}
                className="h-10 rounded-(--radius) border border-input bg-background px-3 text-foreground"
              />
            </FieldRoot>
            <FieldRoot name="member-email" className="flex flex-col gap-1.5">
              <FieldLabel>Email</FieldLabel>
              <FieldControl
                aria-label="Email"
                type="email"
                required
                value={email}
                onValueChange={onEmailChange}
                className="h-10 rounded-(--radius) border border-input bg-background px-3 text-foreground"
              />
            </FieldRoot>
            <FieldRoot name="member-role" className="flex flex-col gap-1.5">
              <FieldLabel>Role</FieldLabel>
              <AppSelect<EditableMemberRole>
                value={role}
                items={ROLE_OPTIONS}
                ariaLabel="Role"
                onValueChange={onRoleChange}
                triggerTestId="ms-member-invite-role"
              />
              <p className="m-0 text-sm text-muted-foreground" data-testid="ms-member-role-summary">
                {role === "Admin"
                  ? "Full workspace access, including inviting/removing members and changing member roles."
                  : "Can view shared missions, worlds, and fleet resources in this workspace; cannot invite or remove members."}
              </p>
            </FieldRoot>
            {error ? (
              <p className="m-0 text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim() || !email.trim()}>
                Add member
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
