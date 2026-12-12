import { useRef, useState } from "react";

export function useLibraryProjectsDialogs(defaultProjectId: string) {
  const [missionDlg, setMissionDlg] = useState<{
    mode: "rename";
    projectId: string;
    missionId: string;
    initialName: string;
  } | null>(null);
  const projectDialogReturnFocusRef = useRef<HTMLElement | null>(null);
  const [projectDlg, setProjectDlgState] = useState<
    { mode: "create" } | { mode: "rename"; projectId: string; initialName: string } | null
  >(null);
  const setProjectDlg = (next: typeof projectDlg) => {
    if (next && projectDlg === null) {
      const active = document.activeElement;
      projectDialogReturnFocusRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
    }
    setProjectDlgState(next);
  };
  const [shareDlg, setShareDlg] = useState<{
    projectId: string;
    missionId: string;
    name: string;
  } | null>(null);
  const [deleteMission, setDeleteMission] = useState<{
    projectId: string;
    missionId: string;
    name: string;
  } | null>(null);
  const [deleteProject, setDeleteProject] = useState<{
    projectId: string;
    name: string;
    missionCount: number;
  } | null>(null);
  const [cloneTarget, setCloneTarget] = useState<{
    missionId: string;
    name: string;
  } | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardKey, setWizardKey] = useState(0);
  const [wizardSeed, setWizardSeed] = useState({ projectId: "", title: "" });

  const openCreateWizard = (targetProjectId = defaultProjectId, title = "") => {
    setWizardSeed({ projectId: targetProjectId, title });
    setWizardKey((key) => key + 1);
    setWizardOpen(true);
  };

  return {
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
  };
}
