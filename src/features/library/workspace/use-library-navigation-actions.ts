import type { LibProject, LibTemplate } from "@/features/library/database/store";
import { getWorkspace, saveActiveWorkspaceId } from "./workspace-data.ts";
import type { LibrarySection } from "@/features/library/library-types";
import type { DroneProfileEditorRoute, WorldRouteView } from "@/features/library/router";

export type LibraryNavigate = (
  section: LibrarySection,
  projectId: string | null,
  droneEditor?: DroneProfileEditorRoute,
  worldView?: WorldRouteView,
  animateRoute?: boolean,
  workspaceSlug?: string,
) => void;

export function useLibraryNavigationActions({
  onNavigate,
  onAnnounce,
  setActiveWorkspaceId,
  workspaceProjects,
  openCreateWizard,
  onOpenTemplate,
}: {
  onNavigate: LibraryNavigate;
  onAnnounce: (message: string) => void;
  setActiveWorkspaceId: (id: string) => void;
  workspaceProjects: LibProject[];
  openCreateWizard: (projectId?: string, title?: string) => void;
  onOpenTemplate: (templateId: string | null) => void;
}) {
  const goto = (next: LibrarySection) => {
    onNavigate(next, null);
    onAnnounce(`${next === "home" ? "Home" : next} opened.`);
  };

  const switchWorkspace = (id: string, animateRoute = true) => {
    const nextWorkspace = getWorkspace(id);
    setActiveWorkspaceId(nextWorkspace.id);
    saveActiveWorkspaceId(nextWorkspace.id);
    onNavigate("projects", null, undefined, undefined, animateRoute, nextWorkspace.slug);
    onAnnounce(`${nextWorkspace.name} selected. Workspace resources updated.`);
  };

  const useTemplate = (template: LibTemplate) => {
    const target = workspaceProjects[0];
    if (!target) {
      onAnnounce("Create a project first.");
      return;
    }
    onOpenTemplate(null);
    openCreateWizard(target.id, template.title);
    onAnnounce(`${template.title} added to ${target.name}.`);
  };

  return { goto, switchWorkspace, useTemplate };
}
