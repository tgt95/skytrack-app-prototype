import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import type { LibraryResourceEditor } from "@/features/library/workspace/use-library-resource-editors";
import type { WorkbenchTopBarAccount } from "@/ui/layout/workbench-chrome";
import { DronesPage } from "./drones-page";
import DroneProfileEditorPage from "@/features/library/drone-profile/drone-profile-editor-page";

export function DronesRoutePage({
  workspaceName,
  currentUserName,
  drones,
  editor,
  account,
  onCreate,
  onEdit,
  onView,
  onDelete,
  onCancel,
  onSave,
}: {
  workspaceName: string;
  currentUserName: string;
  drones: WorkspaceDroneProfile[];
  editor: LibraryResourceEditor<WorkspaceDroneProfile>;
  account?: WorkbenchTopBarAccount;
  onCreate: () => void;
  onEdit: (drone: WorkspaceDroneProfile) => void;
  onView: (drone: WorkspaceDroneProfile) => void;
  onDelete: (drone: WorkspaceDroneProfile) => void;
  onCancel: () => void;
  onSave: (profile: WorkspaceDroneProfile) => void;
}) {
  if (editor) {
    return (
      <DroneProfileEditorPage
        mode={editor.mode}
        profile={editor.profile}
        account={account}
        onCancel={onCancel}
        onSave={onSave}
      />
    );
  }

  return (
    <DronesPage
      workspaceName={workspaceName}
      currentUserName={currentUserName}
      drones={drones}
      onCreate={onCreate}
      onEdit={onEdit}
      onView={onView}
      onDelete={onDelete}
    />
  );
}
