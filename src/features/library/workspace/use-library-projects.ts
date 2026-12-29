import {
  cloneMissionSnapshotIdentity,
  type LibMission,
  type LibProject,
  type SharedMissionRole,
} from "@/features/library/database/store";
import { readAccountProfile } from "@/features/library/account/account-menu-state";
import type { LibraryNavigate } from "./use-library-navigation-actions";
import { libraryToastManager } from "@/features/library/library-toast-manager";
import type { WizardResult } from "@/features/library/create-wizard";
import type { LibraryEntry } from "@/features/library/library-types";
import { useLibraryProjectsData } from "./use-library-projects-data";
import { useLibraryProjectsDialogs } from "./use-library-projects-dialogs";

interface UseLibraryProjectsOptions {
  activeWorkspaceId: string;
  projectId: string | null;
  onNavigate: LibraryNavigate;
  onOpenMission: (entry: LibraryEntry) => void;
  onAnnounce: (text: string) => void;
  setActiveWorkspaceId: (id: string) => void;
}
let localId = 100;
const nextId = (prefix: string) => `${prefix}-local-${Date.now().toString(36)}-${++localId}`;
export function useLibraryProjects({
  activeWorkspaceId,
  projectId,
  onNavigate,
  onOpenMission,
  onAnnounce,
  setActiveWorkspaceId,
}: UseLibraryProjectsOptions) {
  const data = useLibraryProjectsData({
    activeWorkspaceId,
    onNavigate,
    onOpenMission,
    onAnnounce,
    setActiveWorkspaceId,
  });
  const dialogs = useLibraryProjectsDialogs(data.workspaceProjects[0]?.id ?? "");
  const {
    projects,
    workspaceProjects,
    projectsRef,
    commitProjects,
    homeMissions,
    recentMissions,
    starredMissions,
    openProject,
    openMission,
    toggleStar,
  } = data;
  const {
    missionDlg,
    setMissionDlg,
    projectDlg,
    setProjectDlg,
    projectDialogReturnFocusRef,
    shareDlg,
    setShareDlg,
    deleteMission,
    setDeleteMission,
    deleteProject,
    setDeleteProject,
    cloneTarget,
    setCloneTarget,
    wizardOpen,
    setWizardOpen,
    wizardKey,
    wizardSeed,
    openCreateWizard,
  } = dialogs;

  const submitMissionDlg = (title: string) => {
    if (!missionDlg) return;
    const saved = commitProjects(
      projectsRef.current.map((project) =>
        project.id !== missionDlg.projectId
          ? project
          : {
              ...project,
              missions: project.missions.map((mission) =>
                mission.id === missionDlg.missionId
                  ? {
                      ...mission,
                      name: title,
                      updatedAt: new Date().toISOString(),
                    }
                  : mission,
              ),
            },
      ),
    );
    if (!saved) return;
    onAnnounce("Mission has been updated");
    setMissionDlg(null);
  };

  const submitProjectDlg = (title: string) => {
    if (projectDlg?.mode === "rename") {
      const saved = commitProjects(
        projectsRef.current.map((project) =>
          project.id === projectDlg.projectId ? { ...project, name: title } : project,
        ),
      );
      if (!saved) return;
      onAnnounce("Project has been updated");
      setProjectDlg(null);
      return;
    }
    const fresh: LibProject = {
      id: nextId("p"),
      name: title,
      workspaceId: activeWorkspaceId,
      missions: [],
    };
    if (!commitProjects([...projectsRef.current, fresh])) return;
    onAnnounce(`Project ${title} created locally.`);
    setProjectDlg(null);
  };

  const confirmDeleteMission = () => {
    if (!deleteMission) return;
    const saved = commitProjects(
      projectsRef.current.map((project) =>
        project.id !== deleteMission.projectId
          ? project
          : {
              ...project,
              missions: project.missions.filter((mission) => mission.id !== deleteMission.missionId),
            },
      ),
    );
    if (!saved) return;
    onAnnounce("Mission has been deleted");
    setDeleteMission(null);
  };

  const confirmDeleteProject = () => {
    if (!deleteProject) return;
    if (!commitProjects(projectsRef.current.filter((project) => project.id !== deleteProject.projectId))) return;
    if (projectId === deleteProject.projectId) onNavigate("projects", null);
    onAnnounce("Project has been deleted");
    setDeleteProject(null);
  };

  const cloneMission = (targetProjectId: string) => {
    if (!cloneTarget) return;
    const current = projectsRef.current;
    const source = current
      .flatMap((project) => project.missions.map((mission) => ({ project, mission })))
      .find((entry) => entry.mission.id === cloneTarget.missionId);
    if (!source) {
      setCloneTarget(null);
      return;
    }
    const copyId = nextId("m");
    const copyName = `${source.mission.name} (copy)`;
    const copy: LibMission = {
      ...source.mission,
      id: copyId,
      name: copyName,
      missionData: cloneMissionSnapshotIdentity(source.mission.missionData, copyId, copyName),
      updatedAt: new Date().toISOString(),
      starred: false,
      shared: false,
    };
    if (
      !commitProjects(
        current.map((project) =>
          project.id === targetProjectId ? { ...project, missions: [copy, ...project.missions] } : project,
        ),
      )
    )
      return;
    onAnnounce("Mission has been cloned");
    setCloneTarget(null);
  };

  const submitWizard = (result: WizardResult) => {
    const fresh: LibMission = {
      id: nextId("m"),
      name: result.title,
      updatedAt: new Date().toISOString(),
      starred: false,
      shared: false,
      viewOnly: false,
      world: result.world,
      worldType: result.worldType,
      ...(result.worldId ? { worldId: result.worldId } : {}),
      ...(result.worldId ? { worldHomePending: true } : {}),
      ...(result.coverageTerrainId
        ? { coverageTerrainId: result.coverageTerrainId }
        : result.terrainLayer
          ? { terrainLayer: result.terrainLayer }
          : {}),
      ...(result.mapSceneLayer ? { mapSceneLayer: result.mapSceneLayer } : {}),
      ...(result.worldType === "2D" && result.origin ? { origin: result.origin } : {}),
      vehicle: result.vehicle,
      droneId: result.droneId,
    };
    const current = projectsRef.current;
    const target = current.find((project) => project.id === result.projectId);
    const next = current.map((project) =>
      project.id === result.projectId ? { ...project, missions: [fresh, ...project.missions] } : project,
    );
    if (!commitProjects(next)) return;
    setWizardOpen(false);
    onAnnounce(`Mission ${result.title} created in ${target?.name ?? "project"} (${result.world}, ${result.vehicle}).`);
    openMission(result.projectId, target?.name ?? "", fresh.id);
  };

  const shareMission = (email: string) => {
    if (!shareDlg) return false;
    const normalizedEmail = email.trim().toLocaleLowerCase();
    const ownerEmail = readAccountProfile().email.toLocaleLowerCase();
    const mission = projectsRef.current
      .find((project) => project.id === shareDlg.projectId)
      ?.missions.find((item) => item.id === shareDlg.missionId);
    const existing = mission?.sharedWith ?? [];
    if (
      !mission ||
      !normalizedEmail ||
      normalizedEmail === ownerEmail ||
      existing.some((item) => item.toLocaleLowerCase() === normalizedEmail)
    )
      return false;

    const sharedWith = [...existing, email.trim()];
    const saved = commitProjects(
      projectsRef.current.map((project) =>
        project.id !== shareDlg.projectId
          ? project
          : {
              ...project,
              missions: project.missions.map((item) =>
                item.id === shareDlg.missionId
                  ? {
                      ...item,
                      shared: true,
                      sharedWith,
                      sharedRoles: {
                        ...item.sharedRoles,
                        [normalizedEmail]: "view-only",
                      },
                    }
                  : item,
              ),
            },
      ),
    );
    if (!saved) return false;
    onAnnounce(`View only access added for ${email.trim()}.`);
    return true;
  };

  const removeSharedAccess = (email: string) => {
    if (!shareDlg) return;
    const saved = commitProjects(
      projectsRef.current.map((project) =>
        project.id !== shareDlg.projectId
          ? project
          : {
              ...project,
              missions: project.missions.map((mission) => {
                if (mission.id !== shareDlg.missionId) return mission;
                const sharedWith = (mission.sharedWith ?? []).filter(
                  (item) => item.toLocaleLowerCase() !== email.toLocaleLowerCase(),
                );
                const sharedRoles = Object.fromEntries(
                  Object.entries(mission.sharedRoles ?? {}).filter(
                    ([sharedEmail]) => sharedEmail.toLocaleLowerCase() !== email.toLocaleLowerCase(),
                  ),
                );
                return {
                  ...mission,
                  shared: sharedWith.length > 0,
                  sharedWith,
                  sharedRoles,
                };
              }),
            },
      ),
    );
    if (saved) onAnnounce(`Access removed for ${email}.`);
  };

  const updateSharedRole = (email: string, role: SharedMissionRole) => {
    if (!shareDlg) return false;
    const normalizedEmail = email.trim().toLocaleLowerCase();
    const mission = projectsRef.current
      .find((project) => project.id === shareDlg.projectId)
      ?.missions.find((item) => item.id === shareDlg.missionId);
    if (!mission?.sharedWith?.some((item) => item.toLocaleLowerCase() === normalizedEmail)) return false;

    const saved = commitProjects(
      projectsRef.current.map((project) =>
        project.id !== shareDlg.projectId
          ? project
          : {
              ...project,
              missions: project.missions.map((item) =>
                item.id === shareDlg.missionId
                  ? {
                      ...item,
                      sharedRoles: {
                        ...item.sharedRoles,
                        [normalizedEmail]: role,
                      },
                    }
                  : item,
              ),
            },
      ),
    );
    if (saved) {
      const roleLabel = role === "editor" ? "Editor" : "View only";
      onAnnounce(`Access for ${email} changed to ${roleLabel}.`);
      libraryToastManager.add({
        title: `Access for ${email} changed to ${roleLabel}.`,
      });
    }
    return saved;
  };
  return {
    projects,
    workspaceProjects,
    projectsRef,
    commitProjects,
    homeMissions,
    recentMissions,
    starredMissions,
    missionDlg,
    setMissionDlg,
    projectDlg,
    setProjectDlg,
    projectDialogReturnFocusRef,
    shareDlg,
    setShareDlg,
    removeSharedAccess,
    updateSharedRole,
    deleteMission,
    setDeleteMission,
    deleteProject,
    setDeleteProject,
    cloneTarget,
    setCloneTarget,
    wizardOpen,
    setWizardOpen,
    wizardKey,
    wizardSeed,
    openCreateWizard,
    openProject,
    openMission,
    toggleStar,
    submitMissionDlg,
    submitProjectDlg,
    confirmDeleteMission,
    confirmDeleteProject,
    cloneMission,
    submitWizard,
    shareMission,
  };
}
