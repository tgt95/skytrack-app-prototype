import { useEffect } from "react";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import { newDroneProfile } from "@/features/library/database/drone-store";
import type { LibraryResourceEditor } from "./use-library-resource-editors";
import { canManageDroneProfile } from "./use-drone-profile-access";

type DroneEditorRoute = { mode: "create" } | { mode: "edit"; droneId: string };

export function isDroneEditorForProfile(
  editor: LibraryResourceEditor<WorkspaceDroneProfile>,
  profile: WorkspaceDroneProfile,
) {
  return editor?.mode === "edit" && editor.profile.id === profile.id && editor.profile.workspaceId === profile.workspaceId;
}

export function useDroneProfileRoute({
  route,
  editor,
  setEditor,
  workspaceId,
  currentUserName,
  profiles,
  createId,
  onNavigate,
  onAnnounce,
}: {
  route: DroneEditorRoute | null;
  editor: LibraryResourceEditor<WorkspaceDroneProfile>;
  setEditor: (next: LibraryResourceEditor<WorkspaceDroneProfile>) => void;
  workspaceId: string;
  currentUserName: string;
  profiles: WorkspaceDroneProfile[];
  createId: () => string;
  onNavigate: () => void;
  onAnnounce: (message: string) => void;
}) {
  useEffect(() => {
    if (!route) {
      if (editor) setEditor(null);
      return;
    }
    if (route.mode === "create") {
      if (editor?.mode !== "create" || editor.profile.workspaceId !== workspaceId) {
        setEditor({
          mode: "create",
          profile: newDroneProfile(createId(), workspaceId),
        });
      }
      return;
    }
    const profile = profiles.find((item) => item.id === route.droneId);
    if (!profile) {
      setEditor(null);
      onAnnounce("Drone profile not found. Returned to Drones.");
      onNavigate();
      return;
    }
    if (!canManageDroneProfile(profile, currentUserName)) {
      setEditor(null);
      onAnnounce("This drone is read-only because you do not own it.");
      onNavigate();
      return;
    }
    if (!isDroneEditorForProfile(editor, profile)) {
      setEditor({ mode: "edit", profile });
    }
  }, [createId, currentUserName, editor, onAnnounce, onNavigate, profiles, route, setEditor, workspaceId]);
}
