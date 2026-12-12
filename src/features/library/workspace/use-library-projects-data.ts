import { useMemo, useRef, useState } from "react";
import { loadProjects, saveProjects, type LibProject } from "@/features/library/database/store";
import { DEFAULT_WORKSPACE_ID, getWorkspace, saveActiveWorkspaceId } from "./workspace-data.ts";
import type { LibraryNavigate } from "./use-library-navigation-actions";
import type { LibraryEntry } from "@/features/library/library-types";

interface UseLibraryProjectsDataOptions {
  activeWorkspaceId: string;
  onNavigate: LibraryNavigate;
  onOpenMission: (entry: LibraryEntry) => void;
  onAnnounce: (text: string) => void;
  setActiveWorkspaceId: (id: string) => void;
}

export function useLibraryProjectsData({
  activeWorkspaceId,
  onNavigate,
  onOpenMission,
  onAnnounce,
  setActiveWorkspaceId,
}: UseLibraryProjectsDataOptions) {
  const [projects, setProjects] = useState<LibProject[]>(loadProjects);
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const workspaceProjects = useMemo(
    () => projects.filter((project) => (project.workspaceId ?? DEFAULT_WORKSPACE_ID) === activeWorkspaceId),
    [activeWorkspaceId, projects],
  );

  const commitProjects = (next: LibProject[]) => {
    if (!saveProjects(next)) {
      onAnnounce("This change could not be saved in this browser. Check browser storage and try again.");
      return false;
    }
    projectsRef.current = next;
    setProjects(next);
    return true;
  };

  const homeMissions = useMemo(
    () =>
      projects.flatMap((project) =>
        project.missions.map((mission) => {
          const workspace = getWorkspace(project.workspaceId ?? DEFAULT_WORKSPACE_ID);
          return {
            projectId: project.id,
            project: project.name,
            mission,
            workspaceId: workspace.id,
            workspaceName: workspace.name,
          };
        }),
      ),
    [projects],
  );
  const recentMissions = useMemo(
    () =>
      projects.flatMap((project) => {
        const workspaceId = project.workspaceId ?? DEFAULT_WORKSPACE_ID;
        const workspace = getWorkspace(workspaceId);
        return project.missions.map((mission) => ({
          projectId: project.id,
          project: project.name,
          mission,
          workspaceId: workspace.id,
          workspaceName: workspace.name,
        }));
      }),
    [projects],
  );
  const starredMissions = useMemo(
    () =>
      projects.flatMap((owner) =>
        owner.missions
          .filter((mission) => mission.starred)
          .map((mission) => ({
            projectId: owner.id,
            project: owner.name,
            mission,
            workspaceId: getWorkspace(owner.workspaceId ?? DEFAULT_WORKSPACE_ID).id,
            workspaceName: getWorkspace(owner.workspaceId ?? DEFAULT_WORKSPACE_ID).name,
          })),
      ),
    [projects],
  );

  const openProject = (id: string) => {
    const project = projects.find((item) => item.id === id);
    if (!project) return;
    const workspace = getWorkspace(project.workspaceId ?? DEFAULT_WORKSPACE_ID);
    setActiveWorkspaceId(workspace.id);
    saveActiveWorkspaceId(workspace.id);
    onNavigate("projects", id, undefined, undefined, true, workspace.slug);
    onAnnounce(`Project ${project?.name ?? ""} opened. ${project?.missions.length ?? 0} missions.`);
  };

  const openMission = (ownerId: string, projectName: string, missionId: string) => {
    const owner = projectsRef.current.find((project) => project.id === ownerId);
    const mission = owner?.missions.find((entry) => entry.id === missionId);
    if (!owner || !mission) return;
    const workspace = getWorkspace(owner.workspaceId ?? DEFAULT_WORKSPACE_ID);
    setActiveWorkspaceId(workspace.id);
    saveActiveWorkspaceId(workspace.id);
    onOpenMission({
      missionId: mission.id,
      projectId: ownerId,
      project: projectName,
      mission: mission.name,
      workspaceId: workspace.id,
      droneId: mission.droneId,
      vehicle: mission.vehicle,
      world: mission.world,
      worldType: mission.worldType,
      worldId: mission.worldId,
    });
  };

  const toggleStar = (ownerId: string, missionId: string) => {
    const current = projectsRef.current;
    const target = current
      .find((project) => project.id === ownerId)
      ?.missions.find((mission) => mission.id === missionId);
    if (!target) return;
    const saved = commitProjects(
      current.map((project) =>
        project.id !== ownerId
          ? project
          : {
              ...project,
              missions: project.missions.map((mission) =>
                mission.id === missionId ? { ...mission, starred: !mission.starred } : mission,
              ),
            },
      ),
    );
    if (saved) onAnnounce(target.starred ? `Unstarred ${target.name}.` : `Starred ${target.name}.`);
  };

  return {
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
  };
}
