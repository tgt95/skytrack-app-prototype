import type { LibraryCardAction } from "./library-presentation.tsx";
import type { LibMission, LibProject } from "@/features/library/database/store";

export interface LibraryCardActionHandlers {
  openMission: (
    projectId: string,
    projectName: string,
    missionId: string,
  ) => void;
  openProject: (projectId: string) => void;
  toggleStar: (projectId: string, missionId: string) => void;
  renameMission: (projectId: string, mission: LibMission) => void;
  cloneMission: (mission: LibMission) => void;
  shareMission: (projectId: string, mission: LibMission) => void;
  deleteMission: (projectId: string, mission: LibMission) => void;
  renameProject: (project: LibProject) => void;
  deleteProject: (project: LibProject) => void;
  openSharedProject: (projectId: string) => void;
  switchWorkspace: (workspaceId: string) => void;
}

export function createLibraryCardActionHandlers({
  openMission,
  openProject,
  toggleStar,
  switchWorkspace,
  openSharedProject,
  setMissionDialog,
  setCloneTarget,
  setShareDialog,
  setDeleteMission,
  setProjectDialog,
  setDeleteProject,
}: Pick<
  LibraryCardActionHandlers,
  | "openMission"
  | "openProject"
  | "toggleStar"
  | "switchWorkspace"
  | "openSharedProject"
> & {
  setMissionDialog: (
    value: {
      mode: "rename";
      projectId: string;
      missionId: string;
      initialName: string;
    } | null,
  ) => void;
  setCloneTarget: (value: { missionId: string; name: string } | null) => void;
  setShareDialog: (
    value: { projectId: string; missionId: string; name: string } | null,
  ) => void;
  setDeleteMission: (
    value: { projectId: string; missionId: string; name: string } | null,
  ) => void;
  setProjectDialog: (
    value:
      | { mode: "create" }
      | { mode: "rename"; projectId: string; initialName: string }
      | null,
  ) => void;
  setDeleteProject: (
    value: {
      projectId: string;
      name: string;
      missionCount: number;
    } | null,
  ) => void;
}): LibraryCardActionHandlers {
  return {
    openMission,
    openProject,
    toggleStar,
    switchWorkspace,
    openSharedProject,
    renameMission: (projectId, mission) =>
      setMissionDialog({
        mode: "rename",
        projectId,
        missionId: mission.id,
        initialName: mission.name,
      }),
    cloneMission: (mission) =>
      setCloneTarget({ missionId: mission.id, name: mission.name }),
    shareMission: (projectId, mission) =>
      setShareDialog({
        projectId,
        missionId: mission.id,
        name: mission.name,
      }),
    deleteMission: (projectId, mission) =>
      setDeleteMission({
        projectId,
        missionId: mission.id,
        name: mission.name,
      }),
    renameProject: (project) =>
      setProjectDialog({
        mode: "rename",
        projectId: project.id,
        initialName: project.name,
      }),
    deleteProject: (project) =>
      setDeleteProject({
        projectId: project.id,
        name: project.name,
        missionCount: project.missions.length,
      }),
  };
}

export function getMissionCardActions(
  projectId: string,
  projectName: string,
  mission: LibMission,
  handlers: LibraryCardActionHandlers,
): LibraryCardAction[] {
  const actions: LibraryCardAction[] = [
    {
      id: "open",
      label: "Open",
      group: "primary",
      onSelect: () => handlers.openMission(projectId, projectName, mission.id),
    },
  ];

  if (!mission.viewOnly) {
    actions.push(
      {
        id: "star",
        label: mission.starred ? "Unstar" : "Star",
        group: "common",
        onSelect: () => handlers.toggleStar(projectId, mission.id),
      },
      {
        id: "rename",
        label: "Rename",
        group: "common",
        onSelect: () => handlers.renameMission(projectId, mission),
      },
      {
        id: "clone",
        label: "Clone",
        group: "common",
        onSelect: () => handlers.cloneMission(mission),
      },
      {
        id: "share",
        label: "Share",
        group: "common",
        onSelect: () => handlers.shareMission(projectId, mission),
      },
      {
        id: "delete",
        label: "Delete",
        group: "destructive",
        destructive: true,
        onSelect: () => handlers.deleteMission(projectId, mission),
      },
    );
  }

  return actions;
}

export function getProjectCardActions(
  project: LibProject,
  handlers: LibraryCardActionHandlers,
): LibraryCardAction[] {
  return [
    {
      id: "open",
      label: "Open",
      group: "primary",
      onSelect: () => handlers.openProject(project.id),
    },
    {
      id: "rename",
      label: "Rename",
      group: "common",
      onSelect: () => handlers.renameProject(project),
    },
    {
      id: "delete",
      label: "Delete",
      group: "destructive",
      destructive: true,
      onSelect: () => handlers.deleteProject(project),
    },
  ];
}
