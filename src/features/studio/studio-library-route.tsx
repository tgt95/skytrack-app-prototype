import StudioLibrary from "@/features/library/library";
import type { LibraryEntry, LibrarySection } from "@/features/library/library-types";
import type { WorldRouteView } from "@/features/library/router";

export interface StudioLibraryRouteProps {
  announce: string;
  section: LibrarySection;
  workspaceSlug?: string;
  projectId: string | null;
  droneEditorRoute: { mode: "create" } | { mode: "edit"; droneId: string } | null;
  templateId: string | null;
  sharedMissionId: string | null;
  sharedProjectId: string | null;
  worldView: WorldRouteView | null;
  onNavigate: (
    section: LibrarySection,
    projectId: string | null,
    droneEditor?: { mode: "create" } | { mode: "edit"; droneId: string },
  ) => void;
  onOpenTemplate: (templateId: string | null) => void;
  onOpenSharedAccounts: (missionId: string | null) => void;
  onOpenSharedProject: (projectId: string | null) => void;
  onOpenMission: (entry: LibraryEntry) => void;
  onAnnounce: (message: string) => void;
  onLogout: () => void;
}

export default function StudioLibraryRoute({
  announce,
  section,
  workspaceSlug,
  projectId,
  droneEditorRoute,
  templateId,
  sharedMissionId,
  sharedProjectId,
  worldView,
  onNavigate,
  onOpenTemplate,
  onOpenSharedAccounts,
  onOpenSharedProject,
  onOpenMission,
  onAnnounce,
  onLogout,
}: StudioLibraryRouteProps) {
  return (
    <div
      className="ms-root flex flex-col h-[calc(100dvh-3.125rem)] min-h-140 bg-(--background) text-foreground text-sm [@media_(max-width:_61.25rem)]:h-auto [@media_(max-width:_61.25rem)]:min-h-0"
      data-testid="ms-root"
    >
      <StudioLibrary
        announce={announce}
        section={section}
        workspaceSlug={workspaceSlug}
        projectId={projectId}
        droneEditorRoute={droneEditorRoute}
        templateId={templateId}
        sharedMissionId={sharedMissionId}
        sharedProjectId={sharedProjectId}
        worldView={worldView}
        onNavigate={onNavigate}
        onOpenTemplate={onOpenTemplate}
        onOpenSharedAccounts={onOpenSharedAccounts}
        onOpenSharedProject={onOpenSharedProject}
        onOpenMission={onOpenMission}
        onAnnounce={onAnnounce}
        onLogout={onLogout}
      />
    </div>
  );
}
