/* library.tsx — route-local Home / Projects / Project-detail shell for Mission Studio.
   Source evidence (all FACT unless noted):
   - App bundle routes: /home, /projects, /projects/:id, /starred-missions,
     /shared-with-me, /templates, /template/:templateId,
     /mission/:missionId, /shared-accounts/:missionId
     (renderer asset index-DPH7FYaV.js in /tmp/skytrack-asar-inspect.4JSf7T).
   - Sidebar: Home; group "Projects": Projects, Starred Missions
     (disabled when none), Shared with me (disabled when none); group
     "Resources": Learn (external https://getskytrack.com/help/category/
     get-builders-insights), Mission templates, Documentation (disabled).
     Discord card dismiss persists in sessionStorage; org footer opens the
     account menu (/account).
   - Home: PageTitle "Missions created by me" + dashed NewItemButton
     "New Mission" + MissionCardItem grid; then "Mission templates" +
     helper "Learn SkyTrack with Mission templates" + ghost "View all ->"
     to /templates + template grid preview (first 8 of 10); then a Learn
     preview block (below-fold in captures — UNVERIFIED layout, plausible).
   - Mission card: inline title (maxLength 120), "Edited <relative>", "View
     shared accounts" link (-> /shared-accounts/:id), Star/Unstar
     aria-labels, overflow menu (Open/Rename/Clone/Share/Delete),
     "View only" badge for non-owners. Delete confirm: "Delete Mission?"
     / Do you want to delete the "<name>" mission? (destructive). Clone
     toast: "Mission has been cloned".
   - Mission update dialog: "Update Mission", field "Mission title"
     (maxLength 120, autofocus, Enter submits), Cancel + "Save" (disabled
     when empty/unchanged), success surfaced as live-region announce text
     "Mission has been updated".
   - Projects: project-detail breadcrumb Projects › project name; Projects
     page title + primary "+ New Project" (entry projects_header);
     ProjectCardItem grid; project detail breadcrumb adds the project name,
     header + New Mission button (entry project_detail), new missions
     prepend, empty project shows a dashed NewItemButton "New Mission".
   - ProjectCreationDialog: "New Project"/"Update Project", desc "Create
     project to manage your missions", field "Project title" (maxLength
     120), Cancel + Create/Update (disabled when empty/unchanged).
     Delete confirm: "Delete Project?" / Do you want to delete the
     "<name>" project? This action can't be reversed.
   - Starred empty state: Box icon, "No starred missions yet" /
     "Star a mission from a project to keep it close at hand."
   - Shared-with-me empty state: Box icon, "No missions have been shared
     with you yet" / "Missions shared with your account will appear here."
     Error state offers "Try again".
   - Templates page: PageTitle + helper + debounced (500ms) "Search
     templates" textbox + `N result(s) for "keyword"`; skeleton cards while
     loading.
   - ShareMissionDialog: invite one peer by email; invalid, duplicate, and
     owner addresses are rejected; recipients default to View only and can
     change to Editor. The dialog lists each peer's role and supports removal.
   - Home template titles/descriptions below are pixel-observed from live
     captures 08/10-home (v1.2.17); bottom-row descriptions were truncated
     in-capture and are completed here as explicitly mocked copy.
   Local state only (no backend). Icons are Phosphor, controls are
   skytrack-ui, styling uses semantic tokens only. Prototype chrome that is
   NOT the real shell: top bar ("Local preview" badge, "Restart to update"
   mock) and sidebar brand (full SkyTrack logo).
   Share-role and copy-link feedback uses the Library toast manager and live region. */

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { SidebarProvider } from "skytrack-ui/sidebar";

import { seedTemplates, type LibTemplate } from "@/features/library/database/store";
import {
  getSharedProject,
  getWorkspace,
  getWorkspaceBySlug,
  readActiveWorkspaceId,
  saveActiveWorkspaceId,
  SHARED_PROJECTS,
} from "@/features/library/workspace/workspace-data.ts";
import LibraryDialogsHost from "@/features/library/dialogs/library-dialogs-host.tsx";
import LibraryAnnounceRegion from "./library-announce-region";
import LibrarySidebar from "./library-sidebar";
import LibraryTopbar, { droneEditorBreadcrumbName } from "./library-topbar";
import LibraryMainContent from "./library-main-content";
import ProfileSettingsPage from "@/features/library/account/profile-settings-page";
import PreferencesSettingsPage from "@/features/library/account/preferences-settings-page";
import ProfileSettingsSidebar from "@/features/library/account/profile-settings-sidebar";
import WorkspacesSettingsPage from "@/features/library/account/workspaces-settings-page";
import MembersSettingsPage from "@/features/library/account/members-settings-page";
import { useWorkspaceResources } from "@/features/library/workspace/use-workspace-resources.ts";
import { useMapDataImport } from "./use-map-data-import";
import {
  createLibraryResourceEditorActions,
  useLibraryResourceEditors,
} from "@/features/library/workspace/use-library-resource-editors.ts";
import { useLibraryProjects } from "@/features/library/workspace/use-library-projects.ts";
import { useDroneProfileRoute } from "@/features/library/workspace/use-drone-profile-route.ts";
import {
  useLibraryNavigationActions,
  type LibraryNavigate,
} from "@/features/library/workspace/use-library-navigation-actions.ts";
import { useLibraryAccountSettings } from "@/features/library/account/use-library-account-settings.ts";
import { createLibraryCardActionHandlers } from "@/features/library/cards/library-card-actions";
import { DEV_SCENARIO_IDS, useDevRouteScenarioEnabled, useDevScenarioEnabled } from "@/shared/dev-scenario-state";
import { templateSearchAnnouncement, useTemplateSearch } from "./use-template-search";
import type { AIModelCategory, LibraryEntry, LibrarySection } from "./library-types";
import type { DroneProfileEditorRoute, SettingsPage, WorldRouteView } from "./router";
import type { AccountMenuPanel } from "@/ui/components/account-menu";

/* Seeds live in `modules/library/database/*.json` (see `modules/library/database/store.ts`); the
   pixel-observed notes moved there with the data. */
const TEMPLATES: LibTemplate[] = seedTemplates();

let localId = 100;
function nextId(prefix: string): string {
  localId += 1;
  return `${prefix}-local-${Date.now().toString(36)}-${localId}`;
}
export default function StudioLibrary({
  announce,
  section,
  workspaceSlug,
  projectId,
  templateId,
  sharedMissionId,
  sharedProjectId,
  droneEditorRoute,
  worldView,
  settingsPage,
  onNavigate,
  onOpenTemplate,
  onOpenSharedAccounts,
  onOpenSharedProject,
  onOpenMission,
  onAnnounce,
  onOpenProfile,
  onNavigateSettings,
  onLogout,
}: {
  announce: string;
  section: LibrarySection;
  workspaceSlug?: string;
  projectId: string | null;
  templateId: string | null;
  sharedMissionId: string | null;
  sharedProjectId: string | null;
  droneEditorRoute: DroneProfileEditorRoute | null;
  worldView?: WorldRouteView | null;
  settingsPage: SettingsPage | null;
  onNavigate: LibraryNavigate;
  onOpenTemplate: (templateId: string | null) => void;
  onOpenSharedAccounts: (missionId: string | null) => void;
  onOpenSharedProject: (projectId: string | null) => void;
  onOpenMission: (entry: LibraryEntry) => void;
  onAnnounce: (text: string) => void;
  onOpenProfile: () => void;
  onNavigateSettings: (page: SettingsPage) => void;
  onLogout: () => void;
}) {
  const isSettingsRoute = settingsPage !== null;
  const settingsPageName =
    settingsPage === "profile"
      ? "Profile"
      : settingsPage === "preferences"
        ? "Preferences"
        : settingsPage === "workspaces"
          ? "Workspaces"
          : settingsPage === "members"
            ? "Members"
            : null;
  const [aiModelCategory, setAIModelCategory] = useState<AIModelCategory>("all");
  const [runEnvironment, setRunEnvironment] = useState<"local" | "cloud">("local");
  const {
    accountProfile,
    notificationPreferences,
    accountPanel,
    setAccountPanel,
    themePreference,
    missionDesignPreferences,
    updateAccountProfile,
    updateAccountAvatar,
    updateNotificationPreferences,
    updateThemePreference,
    updateMissionDesignPreferences,
  } = useLibraryAccountSettings(onAnnounce);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(
    () => getWorkspaceBySlug(workspaceSlug)?.id ?? readActiveWorkspaceId(),
  );
  useEffect(() => {
    const workspace = getWorkspaceBySlug(workspaceSlug);
    if (!workspace || workspace.id === activeWorkspaceId) return;
    setActiveWorkspaceId(workspace.id);
    saveActiveWorkspaceId(workspace.id);
  }, [activeWorkspaceId, workspaceSlug]);
  const activeWorkspace = getWorkspace(getWorkspaceBySlug(workspaceSlug)?.id ?? activeWorkspaceId);
  const openAccountPanel = (panel: AccountMenuPanel) => {
    if (panel === "profile") {
      onOpenProfile();
      return;
    }
    setAccountPanel(panel);
  };
  const cloudSIMAccessNotGranted = useDevScenarioEnabled(DEV_SCENARIO_IDS.cloudSimAccessNotGranted);
  const libraryEmptyStateEnabled = useDevScenarioEnabled(DEV_SCENARIO_IDS.libraryEmptyState);
  const recentNoFilterResults = useDevRouteScenarioEnabled(DEV_SCENARIO_IDS.recentNoFilterResults);
  const dronesNoSearchResults = useDevRouteScenarioEnabled(DEV_SCENARIO_IDS.dronesNoSearchResults);
  const templatesNoSearchResults = useDevRouteScenarioEnabled(DEV_SCENARIO_IDS.templatesNoSearchResults);
  const worldsNoSearchResults = useDevRouteScenarioEnabled(DEV_SCENARIO_IDS.worldsNoSearchResults);
  const aiModelsNoCategoryResults = useDevRouteScenarioEnabled(DEV_SCENARIO_IDS.aiModelsNoCategoryResults);
  const activeEmptyVariant =
    (section === "recent" && recentNoFilterResults) ||
    (section === "drones" && dronesNoSearchResults) ||
    (section === "templates" && templatesNoSearchResults) ||
    (section === "worlds" && worldsNoSearchResults) ||
    (section === "aimodels" && aiModelsNoCategoryResults);
  const libraryDataEmpty = libraryEmptyStateEnabled && !activeEmptyVariant;
  const canUseCloudSIM = activeWorkspace.role === "Admin" && !cloudSIMAccessNotGranted;
  useEffect(() => {
    if (!canUseCloudSIM) setRunEnvironment("local");
  }, [activeWorkspace.id, canUseCloudSIM]);
  const {
    projects,
    workspaceProjects,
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
  } = useLibraryProjects({
    activeWorkspaceId: activeWorkspace.id,
    projectId,
    onNavigate,
    onOpenMission,
    onAnnounce,
    setActiveWorkspaceId,
  });
  const { query, setQuery, debouncedQuery, filteredTemplates } = useTemplateSearch(TEMPLATES);
  useEffect(() => {
    const searchTerm = debouncedQuery.trim();
    if (section !== "templates" || !searchTerm) return;
    onAnnounce(templateSearchAnnouncement(filteredTemplates.length, searchTerm));
  }, [debouncedQuery, filteredTemplates.length, onAnnounce, section]);
  const {
    droneEditor,
    setDroneEditor,
    deleteDroneId,
    setDeleteDroneId,
    worldEditor,
    setWorldEditor,
    deleteWorldId,
    setDeleteWorldId,
    importModelOpen,
    setImportModelOpen,
    deleteModelId,
    setDeleteModelId,
  } = useLibraryResourceEditors();
  const {
    workspaceDrones,
    workspaceWorlds,
    workspaceMapDatasets,
    skytrackAIModels,
    workspaceAIModels,
    uploadedAIModels,
    sourceMissions,
    droneToDelete,
    deleteDroneReferences,
    worldToDelete,
    deleteWorldReferences,
    modelToDelete,
    deleteModelReferences,
    existingAIModelNames,
    saveDroneProfile: persistDroneProfile,
    deleteDroneProfile,
    saveWorldProfile: persistWorldProfile,
    saveMapDataset: persistMapDataset,
    deleteWorldProfile,
    importAIModel: persistAIModel,
    deleteAIModel: persistAIModelRemoval,
    saveAIModelDetails,
  } = useWorkspaceResources({
    workspaceId: activeWorkspace.id,
    workspaceName: activeWorkspace.name,
    projects,
    deleteDroneId,
    deleteWorldId,
    deleteModelId,
    canEditSharedModels: activeWorkspace.role === "Admin",
    currentUserName: accountProfile.name,
    createId: nextId,
    onAnnounce,
  });
  const mapDataImport = useMapDataImport({
    workspaceId: activeWorkspace.id,
    persistMapDataset,
  });
  const activeProject = projectId ? (workspaceProjects.find((p) => p.id === projectId) ?? null) : null;
  const activeTemplate = templateId ? (TEMPLATES.find((t) => t.id === templateId) ?? null) : null;
  const activeSharedProject = sharedProjectId ? getSharedProject(sharedProjectId) : null;
  const sharedMissionRecord = sharedMissionId
    ? projects
        .flatMap((project) => project.missions.map((mission) => ({ project, mission })))
        .find((record) => record.mission.id === sharedMissionId)
    : null;
  const sharedView = sharedMissionRecord
    ? {
        project: sharedMissionRecord.project.name,
        mission: sharedMissionRecord.mission.name,
      }
    : null;
  const { goto, switchWorkspace, useTemplate } = useLibraryNavigationActions({
    onNavigate,
    onAnnounce,
    setActiveWorkspaceId,
    workspaceProjects,
    openCreateWizard,
    onOpenTemplate,
  });
  const selectProfileSettingsWorkspace = (workspaceId: string) => {
    const nextWorkspace = getWorkspace(workspaceId);
    if (nextWorkspace.id === activeWorkspace.id) return;
    setActiveWorkspaceId(nextWorkspace.id);
    saveActiveWorkspaceId(nextWorkspace.id);
    onAnnounce(`${nextWorkspace.name} selected.`);
  };

  const createDroneId = useCallback(() => nextId("drone"), []);
  useDroneProfileRoute({
    route: droneEditorRoute,
    editor: droneEditor,
    setEditor: setDroneEditor,
    workspaceId: activeWorkspace.id,
    currentUserName: accountProfile.name,
    profiles: workspaceDrones,
    createId: createDroneId,
    onNavigate: () => onNavigate("drones", null),
    onAnnounce,
  });
  const closeDroneEditor = () => onNavigate("drones", null);

  const { saveDroneProfile, deleteDrone, saveWorldProfile, deleteWorld, importAIModel, deleteAIModel } =
    createLibraryResourceEditorActions({
      droneEditor,
      worldEditor,
      deleteDroneId,
      deleteWorldId,
      deleteModelId,
      deleteDroneReferences,
      deleteWorldReferences,
      modelToDelete,
      persistDroneProfile,
      removeDroneProfile: deleteDroneProfile,
      persistWorldProfile,
      removeWorldProfile: deleteWorldProfile,
      persistAIModel,
      removeAIModel: persistAIModelRemoval,
      closeDroneEditor: closeDroneEditor,
      closeWorldEditor: () => setWorldEditor(null),
      clearDeleteDroneId: () => setDeleteDroneId(null),
      clearDeleteWorldId: () => setDeleteWorldId(null),
      clearDeleteModelId: () => setDeleteModelId(null),
      onAIModelImported: () => setAIModelCategory("me"),
    });

  const cardHandlers = createLibraryCardActionHandlers({
    openMission,
    openProject,
    toggleStar,
    switchWorkspace,
    openSharedProject: onOpenSharedProject,
    setMissionDialog: setMissionDlg,
    setCloneTarget,
    setShareDialog: setShareDlg,
    setDeleteMission,
    setProjectDialog: setProjectDlg,
    setDeleteProject,
  });
  const immersiveWorldWorkspace =
    !libraryEmptyStateEnabled &&
    worldView !== null &&
    worldView !== undefined &&
    workspaceWorlds.some((world) => world.id === worldView.worldId) &&
    (worldView.mode === "detail" || worldView.mode === "edit");
  const immersiveDroneWorkspace = !libraryEmptyStateEnabled && Boolean(droneEditor);
  return (
    <div
      className="h-full min-h-0 flex-[1_1_auto] flex flex-col overflow-hidden bg-background text-foreground"
      data-testid="ms-lib"
    >
      <LibraryAnnounceRegion announce={announce} />
      <SidebarProvider
        className="min-h-0 w-full flex-[1_1_auto] flex flex-col overflow-hidden"
        style={{ "--sidebar-width": "18rem" } as CSSProperties}
      >
        {!immersiveWorldWorkspace && !immersiveDroneWorkspace ? (
          <LibraryTopbar
            runEnvironment={runEnvironment}
            canUseCloudSIM={canUseCloudSIM}
            onEnvironmentChange={setRunEnvironment}
            onAnnounce={onAnnounce}
            onNavigate={goto}
            projectName={libraryEmptyStateEnabled ? null : (activeProject?.name ?? null)}
            templateName={libraryEmptyStateEnabled ? null : (activeTemplate?.title ?? null)}
            sharedProjectName={libraryEmptyStateEnabled ? null : (activeSharedProject?.name ?? null)}
            droneEditorName={libraryEmptyStateEnabled ? null : droneEditorBreadcrumbName(droneEditor)}
            settingsPageName={settingsPageName}
            worldView={libraryEmptyStateEnabled ? null : worldView}
            worldName={
              !libraryEmptyStateEnabled && worldView
                ? (workspaceWorlds.find((world) => world.id === worldView.worldId)?.name ?? null)
                : null
            }
            onOpenTemplates={() => onOpenTemplate(null)}
          />
        ) : null}

        <div className="min-h-0 flex-[1_1_auto] flex overflow-hidden bg-(--canvas)" data-testid="ms-lib-body">
          {isSettingsRoute ? (
            <ProfileSettingsSidebar
              activeWorkspace={activeWorkspace}
              onSelectWorkspace={selectProfileSettingsWorkspace}
              activePage={settingsPage ?? "profile"}
              onNavigate={onNavigateSettings}
            />
          ) : (
            <LibrarySidebar
              hidden={immersiveWorldWorkspace || immersiveDroneWorkspace}
              section={section}
              hasStarredItems={!libraryEmptyStateEnabled && starredMissions.length > 0}
              isSharedAccountsDetail={sharedView !== null}
              activeWorkspace={activeWorkspace}
              accountProfile={accountProfile}
              themePreference={themePreference}
              onNavigateSection={goto}
              onNavigateMembers={(workspaceId) => {
                if (workspaceId !== activeWorkspace.id) switchWorkspace(workspaceId, false);
                onNavigateSettings("members");
              }}
              onSwitchWorkspace={switchWorkspace}
              onAnnounce={onAnnounce}
              onOpenAccountPanel={openAccountPanel}
              onUpdateThemePreference={updateThemePreference}
            />
          )}

          {settingsPage === "profile" ? (
            <ProfileSettingsPage
              profile={accountProfile}
              seat={activeWorkspace.plan}
              onSaveProfile={updateAccountProfile}
              onSaveAvatar={updateAccountAvatar}
              onAnnounce={onAnnounce}
            />
          ) : settingsPage === "preferences" ? (
            <PreferencesSettingsPage
              notifications={notificationPreferences}
              missionDesignPreferences={missionDesignPreferences}
              themePreference={themePreference}
              onChangeNotifications={updateNotificationPreferences}
              onChangeMissionDesignPreferences={updateMissionDesignPreferences}
              onUpdateThemePreference={updateThemePreference}
              onAnnounce={onAnnounce}
            />
          ) : settingsPage === "workspaces" ? (
            <WorkspacesSettingsPage profile={accountProfile} onAnnounce={onAnnounce} />
          ) : settingsPage === "members" ? (
            <MembersSettingsPage profile={accountProfile} activeWorkspace={activeWorkspace} onAnnounce={onAnnounce} />
          ) : (
            <LibraryMainContent
              section={section}
              worldView={libraryEmptyStateEnabled ? null : worldView}
              sharedView={libraryEmptyStateEnabled ? null : sharedView}
              activeSharedProject={libraryEmptyStateEnabled ? null : activeSharedProject}
              activeProject={libraryEmptyStateEnabled ? null : activeProject}
              workspaceName={activeWorkspace.name}
              workspaceId={activeWorkspace.id}
              canEditSharedModels={activeWorkspace.role === "Admin"}
              currentUserName={accountProfile.name}
              workspaceProjects={libraryDataEmpty ? [] : workspaceProjects}
              workspaceWorlds={libraryDataEmpty ? [] : workspaceWorlds}
              workspaceDrones={libraryDataEmpty ? [] : workspaceDrones}
              droneProfileEditor={{
                editor: libraryDataEmpty ? null : droneEditor,
                onCancel: closeDroneEditor,
                onSave: saveDroneProfile,
              }}
              skytrackAIModels={libraryDataEmpty ? [] : skytrackAIModels}
              workspaceAIModels={libraryDataEmpty ? [] : workspaceAIModels}
              uploadedAIModels={libraryDataEmpty ? [] : uploadedAIModels}
              sharedProjects={libraryDataEmpty ? [] : SHARED_PROJECTS}
              category={aiModelCategory}
              onCategoryChange={setAIModelCategory}
              homeMissions={libraryDataEmpty ? [] : homeMissions}
              recentMissions={
                libraryDataEmpty
                  ? []
                  : libraryEmptyStateEnabled && recentNoFilterResults && recentMissions.length === 0
                    ? homeMissions.map((entry) => ({
                        ...entry,
                        workspaceId: entry.workspaceId ?? activeWorkspace.id,
                        workspaceName: entry.workspaceName ?? activeWorkspace.name,
                      }))
                    : recentMissions
              }
              starredMissions={libraryDataEmpty ? [] : starredMissions}
              templates={libraryDataEmpty ? [] : TEMPLATES}
              activeTemplate={libraryEmptyStateEnabled ? null : activeTemplate}
              filteredTemplates={libraryDataEmpty ? [] : filteredTemplates}
              query={query}
              debouncedQuery={debouncedQuery}
              onQueryChange={setQuery}
              cardHandlers={cardHandlers}
              onNavigate={onNavigate}
              onCreateMission={openCreateWizard}
              onCreateProject={() => setProjectDlg({ mode: "create" })}
              onRenameProject={(project) =>
                setProjectDlg({
                  mode: "rename",
                  projectId: project.id,
                  initialName: project.name,
                })
              }
              onDeleteProject={(project) =>
                setDeleteProject({
                  projectId: project.id,
                  name: project.name,
                  missionCount: project.missions.length,
                })
              }
              onOpenSharedAccounts={onOpenSharedAccounts}
              onUseTemplate={useTemplate}
              onDeleteWorld={setDeleteWorldId}
              onDeleteWorldDirect={deleteWorldProfile}
              account={{
                profile: accountProfile,
                themePreference,
                onOpenPanel: setAccountPanel,
                onUpdateThemePreference: updateThemePreference,
              }}
              onPersistWorld={persistWorldProfile}
              onAnnounce={onAnnounce}
              onCreateDrone={() => onNavigate("drones", null, { mode: "create" })}
              onEditDrone={(drone) => onNavigate("drones", null, { mode: "edit", droneId: drone.id })}
              onViewDrone={(drone) => onNavigate("drones", null, { mode: "detail", droneId: drone.id })}
              onDeleteDrone={(drone) => setDeleteDroneId({ id: drone.id, workspaceId: drone.workspaceId })}
              onImportAIModel={() => setImportModelOpen(true)}
              onDeleteAIModel={setDeleteModelId}
              onSaveAIModel={saveAIModelDetails}
              onGoHome={() => goto("home")}
            />
          )}
        </div>
      </SidebarProvider>

      <LibraryDialogsHost
        missionSetup={{
          missionDlg,
          setMissionDlg,
          submitMissionDlg,
          wizardOpen,
          setWizardOpen,
          wizardKey,
          projects: workspaceProjects,
          wizardSeed,
          drones: workspaceDrones,
          worlds: workspaceWorlds,
          mapDatasets: workspaceMapDatasets,
          onImportMapData: mapDataImport.importDataset,
          worldImport: { workspaceId: activeWorkspace.id, persistWorldProfile },
          onAnnounce,
          submitWizard,
          projectDlg,
          setProjectDlg,
          projectDialogReturnFocusRef,
          submitProjectDlg,
        }}
        resourceEditors={{
          worldEditor,
          setWorldEditor,
          sourceMissions,
          saveWorldProfile,
          worldImport: {
            workspaceId: activeWorkspace.id,
            persistWorldProfile,
            onAnnounce,
          },
          importModelOpen,
          setImportModelOpen,
          existingAIModelNames,
          importAIModel,
        }}
        missionActions={{
          projects: workspaceProjects,
          onAnnounce,
          shareDlg,
          setShareDlg,
          shareMission,
          removeSharedAccess,
          updateSharedRole,
          cloneTarget,
          setCloneTarget,
          cloneMission,
          setProjectDlg,
          deleteMission,
          setDeleteMission,
          confirmDeleteMission,
          deleteProject,
          setDeleteProject,
          confirmDeleteProject,
        }}
        resourceDeletes={{
          deleteDroneId,
          setDeleteDroneId,
          workspaceName: activeWorkspace.name,
          droneToDelete,
          deleteDroneReferences,
          deleteDrone,
          deleteWorldId,
          setDeleteWorldId,
          worldToDelete,
          deleteWorldReferences,
          deleteWorld,
          deleteModelId,
          setDeleteModelId,
          modelToDelete,
          deleteModelReferences,
          deleteAIModel,
        }}
        account={{
          panel: accountPanel,
          profile: accountProfile,
          notifications: notificationPreferences,
          missionDesignPreferences,
          onClose: () => setAccountPanel(null),
          onSaveProfile: updateAccountProfile,
          onChangeNotifications: updateNotificationPreferences,
          onChangeMissionDesignPreferences: updateMissionDesignPreferences,
          onLogout,
        }}
      />
    </div>
  );
}
