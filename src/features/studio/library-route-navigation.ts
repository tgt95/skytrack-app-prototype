import type { LibraryNavigate } from "@/features/library/workspace/use-library-navigation-actions";
import type { LibrarySection } from "@/features/library/library-types";
import {
  isWorkspaceScopedSection,
  type DroneProfileEditorRoute,
  type MissionStudioRoute,
  type WorldRouteView,
} from "@/features/library/router";
import {
  getWorkspace,
  readActiveWorkspaceId,
} from "@/features/library/workspace/workspace-data";

export function libraryRouteState(route: MissionStudioRoute) {
  return route.kind === "library"
    ? {
        section: route.section,
        workspaceSlug: isWorkspaceScopedSection(route.section)
          ? route.workspaceSlug
          : undefined,
        projectId: route.projectId ?? null,
        droneEditorRoute: route.droneEditor ?? null,
        worldView: route.worldView ?? null,
      }
    : {
        section: "home" as const,
        workspaceSlug: undefined,
        projectId: null,
        droneEditorRoute: null,
        worldView: null,
      };
}

export function createLibraryNavigate(
  route: MissionStudioRoute,
  navigateRoute: (
    route: MissionStudioRoute,
    replace?: boolean,
    animate?: boolean,
  ) => void,
): LibraryNavigate {
  return (
    section: LibrarySection,
    projectId: string | null,
    droneEditor?: DroneProfileEditorRoute,
    worldView?: WorldRouteView,
    animateRoute?: boolean,
    workspaceSlug?: string,
  ) => {
    const targetWorkspaceSlug = isWorkspaceScopedSection(section)
      ? (workspaceSlug ??
        (route.kind !== "not-found" ? route.workspaceSlug : undefined) ??
        getWorkspace(readActiveWorkspaceId()).slug)
      : undefined;
    navigateRoute(
      {
        kind: "library",
        section,
        ...(targetWorkspaceSlug ? { workspaceSlug: targetWorkspaceSlug } : {}),
        ...(projectId ? { projectId } : {}),
        ...(droneEditor ? { droneEditor } : {}),
        ...(worldView ? { worldView } : {}),
      },
      section === "drones" &&
        !droneEditor &&
        route.kind === "library" &&
        Boolean(route.droneEditor),
      animateRoute,
    );
  };
}
