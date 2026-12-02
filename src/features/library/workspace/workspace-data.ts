import { STORAGE_KEYS } from "@/shared/storage-keys";

export interface WorkspaceWorld {
  id: string;
  name: string;
  type: "2D" | "3D";
  location: string;
}

export interface WorkspaceDrone {
  id: string;
  name: string;
  model: string;
  status: string;
  ownerName?: string;
}

export interface WorkspaceDefinition {
  id: string;
  name: string;
  role: "Admin" | "Member";
  worlds: WorkspaceWorld[];
  drones: WorkspaceDrone[];
  aiModels: string[];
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
    drones: [
      {
        id: "mini-pro-v6",
        name: "Mini Pro V6",
        model: "Multirotor · camera payload",
        status: "Ready",
        ownerName: "SkyTrack",
      },
      {
        id: "matrice-4e",
        name: "DJI Matrice 4 Series",
        model: "Enterprise multirotor",
        status: "Ready",
        ownerName: "SkyTrack",
      },
      {
        id: "tiny-whoop",
        name: "Tiny Whoop",
        model: "Personal multirotor",
        status: "Ready",
        ownerName: "Tuan Trinh",
      },
      {
        id: "my-drone-1",
        name: "My drone 1",
        model: "Personal multirotor",
        status: "Ready",
        ownerName: "Tuan Trinh",
      },
      {
        id: "dji-matrice-t300",
        name: "DJI Matrice T300",
        model: "Enterprise multirotor",
        status: "Ready",
        ownerName: "SkyTrack",
      },
      {
        id: "dji-air-2s",
        name: "DJI Air 2S",
        model: "Camera multirotor",
        status: "Ready",
        ownerName: "Jensen Huynh",
      },
    ],
    aiModels: ["Roof inspection v1", "Solar panel detector"],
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
    drones: [
      {
        id: "mavic-3-enterprise",
        name: "Mavic 3 Enterprise",
        model: "DJI · mapping payload",
        status: "Ready",
      },
    ],
    aiModels: ["Coastal building segmentation"],
  },
];

export const SHARED_PROJECTS: SharedProjectFixture[] = [
  {
    id: "coastal-mapping",
    name: "Coastal mapping",
    owner: "Maya Nguyen",
    ownerInitials: "MN",
    workspace: "Coastal survey",
    sharedAgo: "Shared yesterday",
    sharedAt: "2026-11-24T17:51:00.000Z",
    missions: [
      {
        id: "harbor-orthomosaic",
        name: "Harbor orthomosaic",
        worldType: "2D",
        world: "Blank space",
        updatedAt: "2026-11-25T15:02:00.000Z",
      },
    ],
  },
  {
    id: "infrastructure-lab",
    name: "Infrastructure lab",
    owner: "Minh Tran",
    ownerInitials: "MT",
    workspace: "Engineering operations",
    sharedAgo: "Shared 3 days ago",
    sharedAt: "2026-11-22T17:51:00.000Z",
    missions: [
      {
        id: "north-bridge-model",
        name: "North bridge model",
        worldType: "3D",
        world: "North bridge world",
        updatedAt: "2026-11-24T17:02:00.000Z",
      },
    ],
  },
];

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
