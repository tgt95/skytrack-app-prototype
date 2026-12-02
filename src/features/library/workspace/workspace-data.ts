import { STORAGE_KEYS } from "@/shared/storage-keys";
import sharedProjectsSeed from "@/features/library/database/seeds/shared-projects.json";

export interface WorkspaceWorld {
  id: string;
  name: string;
  type: "2D" | "3D";
  location: string;
}

export interface WorkspaceDefinition {
  id: string;
  name: string;
  role: "Admin" | "Member";
  worlds: WorkspaceWorld[];
}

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
  workspace: string;
  sharedAgo: string;
  sharedAt: string;
  missions: SharedMissionFixture[];
}

export const DEFAULT_WORKSPACE_ID = "tuan-workspace";
export const ACTIVE_WORKSPACE_STORAGE_KEY = STORAGE_KEYS.activeWorkspace;

export const WORKSPACES: WorkspaceDefinition[] = [
  {
    id: DEFAULT_WORKSPACE_ID,
    name: "Tuan’s workspace",
    role: "Admin",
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
    name: "Survey operations",
    role: "Member",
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

export const SHARED_PROJECTS =
  sharedProjectsSeed as SharedProjectFixture[];

export function getWorkspace(
  id: string | null | undefined,
): WorkspaceDefinition {
  return WORKSPACES.find((workspace) => workspace.id === id) ?? WORKSPACES[0];
}

export function getSharedProject(
  id: string | null | undefined,
): SharedProjectFixture | null {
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
