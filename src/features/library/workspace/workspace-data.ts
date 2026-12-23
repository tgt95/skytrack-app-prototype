import { STORAGE_KEYS, STORAGE_VERSIONS } from "@/shared/storage-keys";
import sharedProjectsSeed from "@/features/library/database/seeds/shared-projects.json";

export interface WorkspaceWorld {
  id: string;
  name: string;
  type: "2D" | "3D";
  location: string;
}

export type WorkspacePlan = "Community" | "Builder" | "Studio" | "Enterprise";
type LegacyWorkspacePlan = "Free" | "Pro";

export interface WorkspaceDefinition {
  id: string;
  slug: string;
  name: string;
  role: "Admin" | "Member";
  owner?: { name: string; email: string };
  plan: WorkspacePlan;
  activated: boolean;
  worlds: WorkspaceWorld[];
}

type WorkspaceRegistryRecord = Omit<WorkspaceDefinition, "plan" | "activated"> & {
  plan?: WorkspacePlan | LegacyWorkspacePlan;
  activated?: boolean;
};

export interface SharedMissionFixture {
  id: string;
  name: string;
  worldType: "2D" | "3D";
  world: string;
  updatedAt: string;
}

export interface SharedProjectFixture {
  id: string;
  name: string;
  owner: string;
  ownerInitials: string;
  ownerAvatar?: string;
  workspace: string;
  sharedAgo: string;
  sharedAt: string;
  missions: SharedMissionFixture[];
}

export const DEFAULT_WORKSPACE_ID = "tuan-workspace";
export const ACTIVE_WORKSPACE_STORAGE_KEY = STORAGE_KEYS.activeWorkspace;
export const WORKSPACES_STORAGE_KEY = STORAGE_KEYS.workspaces;

const DEFAULT_WORKSPACES: WorkspaceDefinition[] = [
  {
    id: DEFAULT_WORKSPACE_ID,
    slug: "tuan-workspace",
    name: "Tuan’s workspace",
    role: "Admin",
    plan: "Studio",
    activated: true,
    worlds: [
      {
        id: "blank-space",
        name: "Blank space",
        type: "2D",
        location: "No terrain source",
      },
    ],
  },
  {
    id: "survey-operations",
    slug: "survey-operations",
    name: "Survey operations",
    role: "Member",
    owner: { name: "David Mercer", email: "david.mercer@gmail.com" },
    plan: "Community",
    activated: true,
    worlds: [
      {
        id: "blank-space",
        name: "Blank space",
        type: "2D",
        location: "No terrain source",
      },
    ],
  },
  {
    id: "pilot-team",
    slug: "pilot-team",
    name: "Pilot team",
    role: "Admin",
    owner: { name: "David Mercer", email: "david.mercer@gmail.com" },
    plan: "Studio",
    activated: false,
    worlds: [
      {
        id: "blank-space",
        name: "Blank space",
        type: "2D",
        location: "No terrain source",
      },
    ],
  },
  {
    id: "planning-team",
    slug: "planning-team",
    name: "Planning team",
    role: "Admin",
    owner: { name: "Ezra Sullivan", email: "ezra.sullivan@gmail.com" },
    plan: "Studio",
    activated: true,
    worlds: [
      {
        id: "blank-space",
        name: "Blank space",
        type: "2D",
        location: "No terrain source",
      },
    ],
  },
];

const DEFAULT_WORKSPACE_IDS = new Set(DEFAULT_WORKSPACES.map((workspace) => workspace.id));
const DEFAULT_WORKSPACE_BY_ID = new Map(DEFAULT_WORKSPACES.map((workspace) => [workspace.id, workspace]));

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isWorkspacePlan(value: unknown): value is WorkspacePlan {
  return value === "Community" || value === "Builder" || value === "Studio" || value === "Enterprise";
}

function isLegacyWorkspacePlan(value: unknown): value is LegacyWorkspacePlan {
  return value === "Free" || value === "Pro";
}

function isWorkspaceDefinition(value: unknown): value is WorkspaceRegistryRecord {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.slug === "string" &&
    typeof value.name === "string" &&
    (value.role === "Admin" || value.role === "Member") &&
    (value.plan === undefined || isWorkspacePlan(value.plan) || isLegacyWorkspacePlan(value.plan)) &&
    (value.activated === undefined || typeof value.activated === "boolean") &&
    (value.owner === undefined ||
      (isRecord(value.owner) && typeof value.owner.name === "string" && typeof value.owner.email === "string")) &&
    Array.isArray(value.worlds) &&
    value.worlds.every(
      (world) =>
        isRecord(world) &&
        typeof world.id === "string" &&
        typeof world.name === "string" &&
        (world.type === "2D" || world.type === "3D") &&
        typeof world.location === "string",
    )
  );
}

function normalizeWorkspacePlan(
  plan: WorkspaceRegistryRecord["plan"],
  fallback: WorkspacePlan | undefined,
): WorkspacePlan {
  if (plan === "Free") return "Community";
  if (plan === "Pro") return "Studio";
  return plan ?? fallback ?? "Community";
}

function withWorkspacePlan(workspace: WorkspaceRegistryRecord): WorkspaceDefinition {
  return {
    ...workspace,
    plan: normalizeWorkspacePlan(workspace.plan, DEFAULT_WORKSPACE_BY_ID.get(workspace.id)?.plan),
    activated: workspace.activated ?? true,
  };
}

function readWorkspaceRegistry(): WorkspaceDefinition[] {
  try {
    const serialized = localStorage.getItem(WORKSPACES_STORAGE_KEY);
    if (!serialized) return [...DEFAULT_WORKSPACES];

    const stored: unknown = JSON.parse(serialized);
    if (!isRecord(stored) || !Array.isArray(stored.workspaces)) {
      return [...DEFAULT_WORKSPACES];
    }

    const workspaceRecords = stored.workspaces.filter(isWorkspaceDefinition).map(withWorkspacePlan);

    if (stored.version === 1) {
      const ids = new Set(DEFAULT_WORKSPACES.map((workspace) => workspace.id));
      const slugs = new Set(DEFAULT_WORKSPACES.map((workspace) => workspace.slug));
      const customWorkspaces = workspaceRecords.filter((workspace) => {
        if (
          !workspace.id.trim() ||
          !workspace.slug.trim() ||
          !workspace.name.trim() ||
          ids.has(workspace.id) ||
          slugs.has(workspace.slug)
        ) {
          return false;
        }
        ids.add(workspace.id);
        slugs.add(workspace.slug);
        return true;
      });
      return [...DEFAULT_WORKSPACES, ...customWorkspaces];
    }

    if (stored.version !== STORAGE_VERSIONS.workspaces) {
      return [...DEFAULT_WORKSPACES];
    }

    const overrides = new Map<string, WorkspaceDefinition>();
    const customWorkspaces: WorkspaceDefinition[] = [];
    const ids = new Set(DEFAULT_WORKSPACES.map((workspace) => workspace.id));
    const slugs = new Set(DEFAULT_WORKSPACES.map((workspace) => workspace.slug));
    for (const workspace of workspaceRecords) {
      const defaultWorkspace = DEFAULT_WORKSPACE_BY_ID.get(workspace.id);
      if (defaultWorkspace) {
        if (workspace.slug === defaultWorkspace.slug && workspace.name.trim()) {
          overrides.set(workspace.id, workspace);
        }
        continue;
      }
      if (
        !workspace.id.trim() ||
        !workspace.slug.trim() ||
        !workspace.name.trim() ||
        ids.has(workspace.id) ||
        slugs.has(workspace.slug)
      ) {
        continue;
      }
      ids.add(workspace.id);
      slugs.add(workspace.slug);
      customWorkspaces.push(workspace);
    }

    const defaults = DEFAULT_WORKSPACES.map((workspace) => overrides.get(workspace.id) ?? workspace);
    const restored = [...defaults, ...customWorkspaces];
    return restored.length > 0 ? restored : [...DEFAULT_WORKSPACES];
  } catch {
    return [...DEFAULT_WORKSPACES];
  }
}

export const WORKSPACES: WorkspaceDefinition[] = readWorkspaceRegistry();

export function isSeedWorkspace(id: string): boolean {
  return DEFAULT_WORKSPACE_IDS.has(id);
}

export const SHARED_PROJECTS = sharedProjectsSeed as SharedProjectFixture[];

function persistWorkspaceRegistry(workspaces: WorkspaceDefinition[]): void {
  try {
    localStorage.setItem(
      WORKSPACES_STORAGE_KEY,
      JSON.stringify({
        version: STORAGE_VERSIONS.workspaces,
        workspaces,
        deletedWorkspaceIds: [],
      }),
    );
  } catch {
    throw new Error("Workspace changes could not be saved. Check browser storage and try again.");
  }
}

function commitWorkspaceRegistry(workspaces: WorkspaceDefinition[]): void {
  persistWorkspaceRegistry(workspaces);
  WORKSPACES.splice(0, WORKSPACES.length, ...workspaces);
}

export function createWorkspace(name: string): WorkspaceDefinition {
  const trimmedName = name.trim();
  if (!trimmedName) throw new Error("Enter a workspace name.");

  const baseSlug =
    trimmedName
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "workspace";
  let slug = baseSlug;
  let suffix = 2;
  while (
    [...DEFAULT_WORKSPACES, ...WORKSPACES].some(
      (workspace) => workspace.slug === slug || workspace.id === `workspace-${slug}`,
    )
  ) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const workspace: WorkspaceDefinition = {
    id: `workspace-${slug}`,
    slug,
    name: trimmedName,
    role: "Admin",
    plan: "Community",
    activated: true,
    worlds: [
      {
        id: "blank-space",
        name: "Blank space",
        type: "2D",
        location: "No terrain source",
      },
    ],
  };
  commitWorkspaceRegistry([...WORKSPACES, workspace]);
  return workspace;
}

export function updateWorkspaceName(
  id: string,
  name: string,
  actorRole: WorkspaceDefinition["role"],
): WorkspaceDefinition {
  const trimmedName = name.trim();
  if (!trimmedName) throw new Error("Enter a workspace name.");
  const existing = WORKSPACES.find((workspace) => workspace.id === id);
  if (!existing) throw new Error("This workspace is no longer available.");
  if (actorRole !== "Admin" || existing.role !== "Admin")
    throw new Error("Only workspace admins can rename workspaces.");
  const updated = { ...existing, name: trimmedName };
  commitWorkspaceRegistry(WORKSPACES.map((workspace) => (workspace.id === id ? updated : workspace)));
  return updated;
}

export function updateWorkspaceActivation(
  id: string,
  activated: boolean,
  actorRole: WorkspaceDefinition["role"],
): WorkspaceDefinition {
  const existing = WORKSPACES.find((workspace) => workspace.id === id);
  if (!existing) throw new Error("This workspace is no longer available.");
  if (actorRole !== "Admin" || existing.role !== "Admin") {
    throw new Error("Only workspace admins can change workspace activation.");
  }
  const updated = { ...existing, activated };
  commitWorkspaceRegistry(WORKSPACES.map((workspace) => (workspace.id === id ? updated : workspace)));
  return updated;
}

export function removeWorkspaceFromRegistry(id: string): {
  deletedWorkspace: WorkspaceDefinition;
  nextWorkspace: WorkspaceDefinition;
} {
  if (isSeedWorkspace(id)) {
    throw new Error("Seed workspaces cannot be deleted yet.");
  }
  if (WORKSPACES.length <= 1) {
    throw new Error("Keep at least one workspace.");
  }
  const deletedWorkspace = WORKSPACES.find((workspace) => workspace.id === id);
  if (!deletedWorkspace) throw new Error("This workspace is no longer available.");
  const remainingWorkspaces = WORKSPACES.filter((workspace) => workspace.id !== id);
  const nextWorkspace = remainingWorkspaces[0];
  if (!nextWorkspace) throw new Error("Keep at least one workspace.");
  persistWorkspaceRegistry(remainingWorkspaces);
  WORKSPACES.splice(0, WORKSPACES.length, ...remainingWorkspaces);
  return { deletedWorkspace, nextWorkspace };
}

export function getWorkspace(id: string | null | undefined): WorkspaceDefinition {
  const workspace = WORKSPACES.find((item) => item.id === id) ?? WORKSPACES[0];
  if (!workspace) throw new Error("No workspace is available.");
  return workspace;
}

export function getWorkspaceBySlug(slug: string | null | undefined): WorkspaceDefinition | null {
  return WORKSPACES.find((workspace) => workspace.slug === slug) ?? null;
}

export function getSharedProject(id: string | null | undefined): SharedProjectFixture | null {
  return SHARED_PROJECTS.find((project) => project.id === id) ?? null;
}

export function readActiveWorkspaceId(): string {
  try {
    return getWorkspace(localStorage.getItem(ACTIVE_WORKSPACE_STORAGE_KEY)).id;
  } catch {
    return DEFAULT_WORKSPACE_ID;
  }
}

export function saveActiveWorkspaceId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, getWorkspace(id).id);
  } catch {
    /* Workspace switching remains available for this view when storage is unavailable. */
  }
}
