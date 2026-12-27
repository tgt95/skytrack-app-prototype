import type { LibrarySection } from "./library-types";
import { getWorkspaceBySlug } from "@/features/library/workspace/workspace-data";

export type DroneProfileEditorRoute =
  { mode: "create" } | { mode: "edit"; droneId: string } | { mode: "detail"; droneId: string };
export type WorldRouteView =
  | { mode: "detail"; worldId: string }
  | {
      mode: "edit";
      worldId: string;
      step?: "overview" | "ground" | "scale" | "location" | "spawn" | "preview";
    }
  | { mode: "reconstruct"; worldId: string };

export type SettingsPage = "profile" | "preferences" | "workspaces" | "members";

export type MissionStudioRoute =
  | { kind: "profile" }
  | { kind: "settings"; page: Exclude<SettingsPage, "profile"> }
  | {
      kind: "library";
      section: LibrarySection;
      workspaceSlug?: string;
      projectId?: string;
      templateId?: string;
      sharedMissionId?: string;
      sharedProjectId?: string;
      droneEditor?: DroneProfileEditorRoute;
      worldView?: WorldRouteView;
    }
  | { kind: "mission"; missionId: string; workspaceSlug?: string }
  | { kind: "not-found"; pathname: string };

const WORKSPACE_SCOPED_SECTIONS = new Set<LibrarySection>(["projects", "worlds", "drones", "aimodels"]);

export function isWorkspaceScopedSection(section: LibrarySection): boolean {
  return WORKSPACE_SCOPED_SECTIONS.has(section);
}

function isWorkspaceScopedRoute(
  route: MissionStudioRoute,
): route is Extract<MissionStudioRoute, { kind: "mission" | "library" }> {
  return route.kind === "mission" || (route.kind === "library" && isWorkspaceScopedSection(route.section));
}

export function missionStudioRouteKey(route: MissionStudioRoute): string {
  if (route.kind === "profile") return "settings.profile";
  if (route.kind === "settings") return `settings.${route.page}`;
  if (route.kind === "not-found") return "not-found";
  if (route.kind === "mission") return "mission.design";
  if (route.sharedMissionId) return "library.shared-mission";
  if (route.sharedProjectId) return "library.shared-project";
  if (route.droneEditor?.mode === "create") return "library.drones.create";
  if (route.droneEditor?.mode === "edit") return "library.drones.edit";
  if (route.droneEditor?.mode === "detail") return "library.drones.detail";
  if (route.kind === "library" && route.worldView) return `library.worlds.${route.worldView.mode}`;
  if (route.templateId) return "library.template-detail";
  if (route.projectId) return "library.project-detail";
  return `library.${route.section}`;
}

function normalizeBasePath(basePath: string): string {
  if (!basePath || basePath === "/") return "";
  const withoutTrailingSlashes = basePath.replace(/\/+$/, "");
  return withoutTrailingSlashes.startsWith("/") ? withoutTrailingSlashes : `/${withoutTrailingSlashes}`;
}

function stripBasePath(pathname: string, basePath: string): string {
  const normalizedBase = normalizeBasePath(basePath);
  if (!normalizedBase) return pathname;
  if (pathname === normalizedBase || pathname === `${normalizedBase}/`) return "/";
  return pathname.startsWith(`${normalizedBase}/`) ? pathname.slice(normalizedBase.length) : pathname;
}

function addBasePath(pathname: string, basePath: string): string {
  const normalizedBase = normalizeBasePath(basePath);
  if (!normalizedBase) return pathname;
  return `${normalizedBase}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

function decodeSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function parseRouteWithoutWorkspace(pathname: string, basePath = "/"): MissionStudioRoute {
  const appPathname = stripBasePath(pathname, basePath);
  const rawSegments = appPathname.split("/").filter(Boolean);
  const segments = rawSegments.map(decodeSegment);
  if (segments.some((segment) => segment === null)) return { kind: "not-found", pathname: appPathname };
  const [first, second, third] = segments as string[];

  if (first === "settings" && second === "profile" && !third && segments.length === 2) {
    return { kind: "profile" };
  }
  if (
    first === "settings" &&
    (second === "preferences" || second === "workspaces" || second === "members") &&
    !third &&
    segments.length === 2
  ) {
    return { kind: "settings", page: second };
  }
  if (!first || (first === "home" && !second)) return { kind: "library", section: "home" };
  if (first === "projects" && !second) return { kind: "library", section: "projects" };
  if (first === "projects" && second && !third) {
    return { kind: "library", section: "projects", projectId: second };
  }
  if (first === "recent" && !second) return { kind: "library", section: "recent" };
  if (first === "worlds" && !second) return { kind: "library", section: "worlds" };
  if (first === "worlds" && second && segments.length === 2)
    return {
      kind: "library",
      section: "worlds",
      worldView: { mode: "detail", worldId: second },
    };
  if (first === "worlds" && second && third === "edit" && segments.length === 3)
    return {
      kind: "library",
      section: "worlds",
      worldView: { mode: "edit", worldId: second },
    };
  if (first === "worlds" && second && third === "reconstruct" && segments.length === 3)
    return {
      kind: "library",
      section: "worlds",
      worldView: { mode: "reconstruct", worldId: second },
    };
  if (first === "drones" && second === "new" && !third && segments.length === 2) {
    return {
      kind: "library",
      section: "drones",
      droneEditor: { mode: "create" },
    };
  }
  if (first === "drones" && second && third === "edit" && segments.length === 3) {
    return {
      kind: "library",
      section: "drones",
      droneEditor: { mode: "edit", droneId: second },
    };
  }
  if (first === "drones" && second && !third && segments.length === 2) {
    return {
      kind: "library",
      section: "drones",
      droneEditor: { mode: "detail", droneId: second },
    };
  }
  if (first === "drones" && !second) return { kind: "library", section: "drones" };
  if (first === "download" && !second) return { kind: "library", section: "download" };
  if (first === "starred-missions" && !second) return { kind: "library", section: "starred" };
  if (first === "shared-with-me" && !second) return { kind: "library", section: "shared" };
  if (first === "shared-projects" && second && !third) {
    return { kind: "library", section: "shared", sharedProjectId: second };
  }
  if (first === "learn" && !second) return { kind: "library", section: "learn" };
  if (first === "templates" && !second) return { kind: "library", section: "templates" };
  if (first === "template" && second && !third) {
    return { kind: "library", section: "templates", templateId: second };
  }
  if ((first === "docs" || first === "documentation") && !second) return { kind: "library", section: "docs" };
  if ((first === "ai-models" || first === "aimodels") && !second) return { kind: "library", section: "aimodels" };
  if (first === "logs" && !second) return { kind: "library", section: "logs" };
  if (first === "shared-accounts" && second && !third) {
    return { kind: "library", section: "home", sharedMissionId: second };
  }
  if ((first === "mission" || first === "detail" || first === "mission-studio") && second && !third) {
    return { kind: "mission", missionId: second };
  }

  return { kind: "not-found", pathname: appPathname };
}

export function parseMissionStudioRoute(pathname: string, basePath = "/"): MissionStudioRoute {
  const appPathname = stripBasePath(pathname, basePath);
  const segments = appPathname.split("/").filter(Boolean);
  if (segments[0] !== "workspaces") {
    return parseRouteWithoutWorkspace(pathname, basePath);
  }

  const workspaceSlug = segments[1] ? decodeSegment(segments[1]) : null;
  const workspace = workspaceSlug ? getWorkspaceBySlug(workspaceSlug) : null;
  if (!workspace) return { kind: "not-found", pathname: appPathname };

  const nestedPath = segments.slice(2).map(decodeSegment);
  if (nestedPath.some((segment) => segment === null)) return { kind: "not-found", pathname: appPathname };
  const parsed = parseRouteWithoutWorkspace(`/${(nestedPath as string[]).join("/")}`, "/");
  if (parsed.kind === "not-found") return { kind: "not-found", pathname: appPathname };
  return isWorkspaceScopedRoute(parsed) ? { ...parsed, workspaceSlug: workspace.slug } : parsed;
}

function routePathWithoutWorkspace(route: MissionStudioRoute, basePath = "/"): string {
  if (route.kind === "not-found") return addBasePath(route.pathname, basePath);
  if (route.kind === "profile") return addBasePath("/settings/profile", basePath);
  if (route.kind === "settings") return addBasePath(`/settings/${route.page}`, basePath);
  if (route.kind === "mission") return addBasePath(`/mission/${encodeURIComponent(route.missionId)}`, basePath);
  if (route.sharedMissionId)
    return addBasePath(`/shared-accounts/${encodeURIComponent(route.sharedMissionId)}`, basePath);
  if (route.sharedProjectId)
    return addBasePath(`/shared-projects/${encodeURIComponent(route.sharedProjectId)}`, basePath);
  if (route.droneEditor?.mode === "create") return addBasePath("/drones/new", basePath);
  if (route.droneEditor?.mode === "edit")
    return addBasePath(`/drones/${encodeURIComponent(route.droneEditor.droneId)}/edit`, basePath);
  if (route.droneEditor?.mode === "detail")
    return addBasePath(`/drones/${encodeURIComponent(route.droneEditor.droneId)}`, basePath);
  if (route.templateId) return addBasePath(`/template/${encodeURIComponent(route.templateId)}`, basePath);
  if (route.section === "projects" && route.projectId) {
    return addBasePath(`/projects/${encodeURIComponent(route.projectId)}`, basePath);
  }
  if (route.kind === "library" && route.worldView) {
    const worldPath = `/worlds/${encodeURIComponent(route.worldView.worldId)}`;
    const suffix = route.worldView.mode === "detail" ? "" : `/${route.worldView.mode}`;
    return addBasePath(`${worldPath}${suffix}`, basePath);
  }

  const paths: Record<LibrarySection, string> = {
    home: "/home",
    recent: "/recent",
    projects: "/projects",
    worlds: "/worlds",
    drones: "/drones",
    starred: "/starred-missions",
    shared: "/shared-with-me",
    learn: "/learn",
    templates: "/templates",
    docs: "/docs",
    aimodels: "/ai-models",
    logs: "/logs",
    download: "/download",
  };
  return addBasePath(paths[route.section], basePath);
}

export function missionStudioRoutePath(route: MissionStudioRoute, basePath = "/"): string {
  const path = routePathWithoutWorkspace(route, basePath);
  const workspaceSlug = route.kind !== "not-found" && isWorkspaceScopedRoute(route) ? route.workspaceSlug : undefined;
  if (!workspaceSlug) return path;

  const appPath = stripBasePath(path, basePath);
  return addBasePath(`/workspaces/${encodeURIComponent(workspaceSlug)}${appPath === "/" ? "" : appPath}`, basePath);
}
