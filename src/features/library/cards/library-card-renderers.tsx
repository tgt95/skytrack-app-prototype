import { type ReactNode } from "react";
import type {
  LibMission,
  LibProject,
  LibTemplate,
} from "@/features/library/database/store";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import {
  MissionCard,
  RecentMissionCard,
  SharedMissionCard,
  type SharedMission,
} from "./mission-cards.tsx";
import {
  ProjectCard,
  SharedProjectCard,
  TemplateCard,
  type SharedProject,
} from "./library-cards.tsx";
import { type LibraryCardAction } from "./library-presentation.tsx";
import { resolveMissionWorldAssetId } from "./mission-world-asset.ts";
import { missionStudioRoutePath } from "@/features/library/router";
import { getWorkspace } from "@/features/library/workspace/workspace-data";

interface LibraryCardRenderersOptions {
  username: string;
  worlds: WorkspaceWorldRecord[];
  openMission: (
    projectId: string,
    projectName: string,
    missionId: string,
  ) => void;
  openProject: (projectId: string) => void;
  toggleStar: (projectId: string, missionId: string) => void;
  toggleProjectStar: (projectId: string) => void;
  setMissionDlg: (
    value: {
      mode: "rename";
      projectId: string;
      missionId: string;
      initialName: string;
    } | null,
  ) => void;
  setProjectDlg: (
    value:
      | { mode: "create" }
      | { mode: "rename"; projectId: string; initialName: string }
      | null,
  ) => void;
  setShareDlg: (
    value: { projectId: string; missionId: string; name: string } | null,
  ) => void;
  setDeleteMission: (
    value: { projectId: string; missionId: string; name: string } | null,
  ) => void;
  setDeleteProject: (
    value: { projectId: string; name: string; missionCount: number } | null,
  ) => void;
  setCloneTarget: (value: { missionId: string; name: string } | null) => void;
  onOpenSharedProject: (projectId: string) => void;
  onSwitchWorkspace: (workspaceId: string) => void;
}

export function useLibraryCardRenderers({
  username,
  worlds,
  openMission,
  openProject,
  toggleStar,
  toggleProjectStar,
  setMissionDlg,
  setProjectDlg,
  setShareDlg,
  setDeleteMission,
  setDeleteProject,
  setCloneTarget,
  onOpenSharedProject,
  onSwitchWorkspace,
}: LibraryCardRenderersOptions) {
  const worldAssetForMission = (mission: LibMission) =>
    resolveMissionWorldAssetId(mission, worlds);
  const missionActions = (
    projectId: string,
    projectName: string,
    mission: LibMission,
  ): LibraryCardAction[] => {
    const actions: LibraryCardAction[] = [
      {
        id: "open",
        label: "Open",
        group: "primary",
        onSelect: () => openMission(projectId, projectName, mission.id),
      },
    ];
    if (!mission.viewOnly) {
      actions.push(
        {
          id: "star",
          label: mission.starred ? "Unstar" : "Star",
          group: "common",
          onSelect: () => toggleStar(projectId, mission.id),
        },
        {
          id: "rename",
          label: "Rename",
          group: "common",
          onSelect: () =>
            setMissionDlg({
              mode: "rename",
              projectId,
              missionId: mission.id,
              initialName: mission.name,
            }),
        },
        {
          id: "clone",
          label: "Clone",
          group: "common",
          onSelect: () =>
            setCloneTarget({ missionId: mission.id, name: mission.name }),
        },
        {
          id: "share",
          label: "Share",
          group: "common",
          onSelect: () =>
            setShareDlg({
              projectId,
              missionId: mission.id,
              name: mission.name,
            }),
        },
        {
          id: "delete",
          label: "Delete",
          group: "destructive",
          destructive: true,
          onSelect: () =>
            setDeleteMission({
              projectId,
              missionId: mission.id,
              name: mission.name,
            }),
        },
      );
    }
    return actions;
  };

  const missionCard = (
    projectId: string,
    projectName: string,
    mission: LibMission,
    testId: string,
  ): ReactNode => (
    <MissionCard
      projectName={projectName}
      mission={mission}
      worldAssetId={worldAssetForMission(mission)}
      username={username}
      testId={testId}
      actions={missionActions(projectId, projectName, mission)}
      onToggleStar={
        mission.viewOnly ? undefined : () => toggleStar(projectId, mission.id)
      }
      onOpen={() => openMission(projectId, projectName, mission.id)}
    />
  );

  const projectCard = (project: LibProject): ReactNode => {
    const handleOpen = () => openProject(project.id);
    return (
      <ProjectCard
        project={project}
        onOpen={handleOpen}
        onToggleStar={() => toggleProjectStar(project.id)}
        actions={[
          { id: "open", label: "Open", group: "primary", onSelect: handleOpen },
          {
            id: "rename",
            label: "Rename",
            group: "common",
            onSelect: () =>
              setProjectDlg({
                mode: "rename",
                projectId: project.id,
                initialName: project.name,
              }),
          },
          {
            id: "delete",
            label: "Delete",
            group: "destructive",
            destructive: true,
            onSelect: () =>
              setDeleteProject({
                projectId: project.id,
                name: project.name,
                missionCount: project.missions.length,
              }),
          },
        ]}
      />
    );
  };

  const templateCard = (
    template: LibTemplate,
    testId: string,
    onOpen: () => void,
    hideMeta = false,
  ): ReactNode => (
    <TemplateCard
      template={template}
      testId={testId}
      onOpen={onOpen}
      hideMeta={hideMeta}
    />
  );

  const recentCard = (
    projectId: string,
    projectName: string,
    mission: LibMission,
    testId: string,
    workspaceName?: string,
    workspaceId?: string,
  ): ReactNode => (
    <RecentMissionCard
      projectName={projectName}
      workspaceName={workspaceName}
      onSelectWorkspace={
        workspaceId ? () => onSwitchWorkspace(workspaceId) : undefined
      }
      projectHref={missionStudioRoutePath(
        {
          kind: "library",
          section: "projects",
          projectId,
          ...(workspaceId
            ? { workspaceSlug: getWorkspace(workspaceId).slug }
            : {}),
        },
        import.meta.env.BASE_URL,
      )}
      mission={mission}
      worldAssetId={worldAssetForMission(mission)}
      username={username}
      testId={testId}
      actions={missionActions(projectId, projectName, mission)}
      onToggleStar={
        mission.viewOnly ? undefined : () => toggleStar(projectId, mission.id)
      }
      onOpen={() => openMission(projectId, projectName, mission.id)}
      onOpenProject={() => openProject(projectId)}
    />
  );

  return {
    missionCard,
    projectCard,
    templateCard,
    recentCard,
    sharedProjectCard: (project: SharedProject) => (
      <SharedProjectCard
        project={project}
        onOpen={() => onOpenSharedProject(project.id)}
      />
    ),
    sharedMissionCard: (mission: SharedMission, ownerName: string) => (
      <SharedMissionCard mission={mission} ownerName={ownerName} />
    ),
  };
}
