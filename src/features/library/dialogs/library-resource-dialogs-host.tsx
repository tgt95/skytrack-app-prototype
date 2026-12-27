import { WarningCircleIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { ConfirmDeleteDialog } from "@/ui/components/confirm-delete-dialog";
import { WorldProfileDialog } from "./workspace-resource-dialogs.tsx";
import { ImportAIModelDialog } from "./import-ai-model-dialog.tsx";
import { useWorldGlbImport, type ImportedWorldDetails } from "@/features/library/use-world-glb-import";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import type { WorkspaceDroneKey } from "@/features/library/workspace/use-library-resource-editors";
import type {
  WorkspaceAIModelRecord,
  WorkspaceWorldRecord,
} from "@/features/library/database/workspace-resources-store";

type ProfileEditor<T> = { mode: "create" | "edit"; profile: T } | null;
type MissionReference = { project: string; mission: string };

export interface LibraryResourceEditorDialogsProps {
  worldEditor: ProfileEditor<WorkspaceWorldRecord>;
  setWorldEditor: (next: ProfileEditor<WorkspaceWorldRecord>) => void;
  sourceMissions: { id: string; projectName: string; missionName: string }[];
  saveWorldProfile: (profile: WorkspaceWorldRecord) => void;
  worldImport: {
    workspaceId: string;
    persistWorldProfile: (profile: WorkspaceWorldRecord, mode: "create" | "edit") => boolean;
    onAnnounce: (message: string) => void;
  };
  importModelOpen: boolean;
  setImportModelOpen: (open: boolean) => void;
  existingAIModelNames: string[];
  importAIModel: (file: { name: string; description: string; fileName: string; fileSize: number }) => boolean;
}

export function LibraryResourceEditorDialogs({
  worldEditor,
  setWorldEditor,
  sourceMissions,
  saveWorldProfile,
  worldImport,
  importModelOpen,
  setImportModelOpen,
  existingAIModelNames,
  importAIModel,
}: LibraryResourceEditorDialogsProps) {
  const { importWorld, replaceWorldFile } = useWorldGlbImport({
    workspaceId: worldImport.workspaceId,
    persistWorld: (profile, mode) => worldImport.persistWorldProfile(profile, mode),
  });

  const importWorldProfile = async (profile: WorkspaceWorldRecord, file: File, mode: "create" | "edit") => {
    if (mode === "edit") {
      const { cleanupWarning } = await replaceWorldFile(profile, file);
      setWorldEditor(null);
      if (cleanupWarning) worldImport.onAnnounce(cleanupWarning);
      return;
    }

    const details: ImportedWorldDetails = {
      location: profile.location,
      status: profile.status,
      sourceType: profile.sourceType,
      sourceMissionId: profile.sourceMissionId,
      sourceMissionLabel: profile.sourceMissionLabel,
      sourceFlightReference: profile.sourceFlightReference,
      reconstructionReference: profile.reconstructionReference,
      note: profile.note,
    };
    await importWorld(file, profile.name, details);
    setWorldEditor(null);
  };

  return (
    <>
      <WorldProfileDialog
        open={worldEditor !== null}
        mode={worldEditor?.mode ?? "create"}
        profile={worldEditor?.profile ?? null}
        sourceMissions={sourceMissions}
        onClose={() => setWorldEditor(null)}
        onSave={saveWorldProfile}
        onImportWorld={(profile, file, mode) => importWorldProfile(profile, file, mode)}
      />
      <ImportAIModelDialog
        open={importModelOpen}
        existingNames={existingAIModelNames}
        onClose={() => setImportModelOpen(false)}
        onImport={importAIModel}
      />
    </>
  );
}

export interface LibraryResourceDeleteDialogsProps {
  deleteDroneId: WorkspaceDroneKey | null;
  setDeleteDroneId: (key: WorkspaceDroneKey | null) => void;
  workspaceName: string;
  droneToDelete: WorkspaceDroneProfile | null;
  deleteDroneReferences: MissionReference[];
  deleteDrone: () => void;
  deleteWorldId: string | null;
  setDeleteWorldId: (id: string | null) => void;
  worldToDelete: WorkspaceWorldRecord | null;
  deleteWorldReferences: MissionReference[];
  deleteWorld: () => void;
  deleteModelId: string | null;
  setDeleteModelId: (id: string | null) => void;
  modelToDelete: WorkspaceAIModelRecord | null;
  deleteModelReferences: MissionReference[];
  deleteAIModel: () => void;
}

export function LibraryResourceDeleteDialogs({
  deleteDroneId,
  setDeleteDroneId,
  workspaceName,
  droneToDelete,
  deleteDroneReferences,
  deleteDrone,
  deleteWorldId,
  setDeleteWorldId,
  worldToDelete,
  deleteWorldReferences,
  deleteWorld,
  deleteModelId,
  setDeleteModelId,
  modelToDelete,
  deleteModelReferences,
  deleteAIModel,
}: LibraryResourceDeleteDialogsProps) {
  return (
    <>
      <ConfirmDeleteDialog
        open={deleteDroneId !== null}
        onOpenChange={(v: boolean) => {
          if (!v) setDeleteDroneId(null);
        }}
        ariaLabel="Delete drone profile"
        title="Delete drone profile?"
        description={droneToDelete ? `Delete ${droneToDelete.name} from ${workspaceName}?` : null}
        warning={
          deleteDroneReferences.length > 0 ? (
            <>
              <p className="mt-0 mx-0 mb-2">
                This Drone is selected by {deleteDroneReferences.length} mission
                {deleteDroneReferences.length === 1 ? "" : "s"}. Change those missions to another Drone before deleting
                this profile.
              </p>
              <ul className="flex flex-col gap-1.25 m-0 pl-4.5">
                {deleteDroneReferences.map((reference) => (
                  <li key={`${reference.project}-${reference.mission}`}>
                    <strong>{reference.mission}</strong>
                    <span className="ml-1.5 text-muted-foreground">{reference.project}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null
        }
        confirmDisabled={!droneToDelete || deleteDroneReferences.length > 0}
        confirmLabel="Delete Drone"
        onConfirm={deleteDrone}
      />
      <ConfirmDeleteDialog
        open={deleteWorldId !== null}
        onOpenChange={(v: boolean) => {
          if (!v) setDeleteWorldId(null);
        }}
        ariaLabel="Delete World"
        title={deleteWorldReferences.length > 0 ? "World is in use" : "Delete World?"}
        description={worldToDelete ? `${worldToDelete.name} · ${workspaceName}` : null}
        warning={
          deleteWorldReferences.length > 0 ? (
            <>
              <p className="mt-0 mx-0 mb-2">
                This World is selected by {deleteWorldReferences.length} mission
                {deleteWorldReferences.length === 1 ? "" : "s"}. Reassign those missions before deleting it, or archive
                the World.
              </p>
              <ul className="flex flex-col gap-1.25 m-0 pl-4.5">
                {deleteWorldReferences.map((reference) => (
                  <li key={`${reference.project}-${reference.mission}`}>
                    <strong>{reference.mission}</strong>
                    <span className="ml-1.5 text-muted-foreground">{reference.project}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null
        }
        confirmDisabled={deleteWorldReferences.length > 0}
        confirmLabel="Delete World"
        onConfirm={deleteWorld}
      >
        {deleteWorldReferences.length === 0 ? (
          <p className="col-span-full">
            This removes the World record. Any source and reconstruction references stored here will also be removed.
          </p>
        ) : null}
      </ConfirmDeleteDialog>
      <ConfirmDeleteDialog
        open={deleteModelId !== null}
        onOpenChange={(v: boolean) => {
          if (!v) setDeleteModelId(null);
        }}
        ariaLabel="Remove AI model"
        title={deleteModelReferences.length > 0 ? "Model is used in missions" : "Remove AI model?"}
        description={modelToDelete ? `Delete ${modelToDelete.name} from ${workspaceName}?` : null}
        warning={
          deleteModelReferences.length > 0 ? (
            <>
              <p className="mt-0 mx-0 mb-2">
                This model is used by {deleteModelReferences.length} mission
                {deleteModelReferences.length === 1 ? "" : "s"}. Removing it deletes the model record; saved mission
                settings will still reference its ID.
              </p>
              <ul className="flex flex-col gap-1.25 m-0 pl-4.5">
                {deleteModelReferences.map((reference) => (
                  <li key={`${reference.project}-${reference.mission}`}>
                    <strong>{reference.mission}</strong>
                    <span className="ml-1.5 text-muted-foreground">{reference.project}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null
        }
        confirmLabel="Remove model"
        onConfirm={deleteAIModel}
      >
        {deleteModelReferences.length === 0 ? (
          <Alert variant="destructive">
            <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
            <AlertDescription>This removes the model from the Workspace model list.</AlertDescription>
          </Alert>
        ) : null}
      </ConfirmDeleteDialog>
    </>
  );
}
