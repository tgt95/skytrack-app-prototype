import { useState } from "react";
import { Button } from "skytrack-ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import { PageHeader } from "skytrack-ui/page-header";
import type { LibMission, LibProject, LibTemplate } from "@/features/library/database/store";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import type { LibraryResourceEditor } from "@/features/library/workspace/use-library-resource-editors";
import type { LibraryNavigate } from "@/features/library/workspace/use-library-navigation-actions";
import type {
  WorkspaceAIModelRecord,
  WorkspaceWorldRecord,
} from "@/features/library/database/workspace-resources-store";
import { ContentPageLayout } from "@/ui/layout/content-page-layout";
import type { WorkbenchTopBarAccount } from "@/ui/layout/workbench-chrome";
import { TemplateAttribution } from "@/features/library/cards/template-attribution";
import type { SharedProjectFixture } from "@/features/library/workspace/workspace-data";
import { getTemplateThumbnail } from "@/features/library/cards/template-thumbnails.ts";
import { HomePage } from "@/features/library/pages/home-page";
import RecentPage from "@/features/library/pages/recent-page";
import StarredPage from "@/features/library/pages/starred-page";
import TemplatesPage from "@/features/library/pages/templates-page";
import { SharedAccountsPage, SharedProjectPage, SharedWithMePage } from "@/features/library/pages/shared-pages";
import { AIModelsPage } from "./workspace-resource-pages";
import { WorldsRoutePage } from "@/features/library/worlds/worlds-route-page";
import { ProjectDetailPage, ProjectsPage } from "./project-pages";
import type { LibraryCardActionHandlers } from "@/features/library/cards/library-card-actions";
import DownloadPage from "@/features/library/pages/download-page";
import LearnPage from "@/features/library/pages/learn-page";
import { LogAnalysisPageContent } from "@/features/library/pages/log-analysis-page-content";
import { DronesRoutePage } from "@/features/library/pages/drones-route-page";
import type { AIModelCategory, LibrarySection } from "./library-types";
import type { WorldRouteView } from "./router";
type MissionEntry = {
  projectId: string;
  project: string;
  mission: LibMission;
  workspaceId?: string;
  workspaceName?: string;
};

interface LibraryMainContentProps {
  section: LibrarySection;
  worldView?: WorldRouteView | null;
  sharedView: { project: string; mission: string } | null;
  activeSharedProject: SharedProjectFixture | null;
  activeProject: LibProject | null;
  workspaceName: string;
  workspaceId: string;
  canEditSharedModels: boolean;
  currentUserName: string;
  workspaceProjects: LibProject[];
  workspaceWorlds: WorkspaceWorldRecord[];
  workspaceDrones: WorkspaceDroneProfile[];
  droneProfileEditor: {
    editor: LibraryResourceEditor<WorkspaceDroneProfile>;
    onCancel: () => void;
    onSave: (profile: WorkspaceDroneProfile) => void;
  };
  skytrackAIModels: WorkspaceAIModelRecord[];
  workspaceAIModels: WorkspaceAIModelRecord[];
  uploadedAIModels: WorkspaceAIModelRecord[];
  sharedProjects: SharedProjectFixture[];
  category: AIModelCategory;
  onCategoryChange: (category: AIModelCategory) => void;
  homeMissions: MissionEntry[];
  recentMissions: Array<
    MissionEntry & {
      workspaceId: string;
      workspaceName: string;
    }
  >;
  starredMissions: Array<MissionEntry & { workspaceId: string; workspaceName: string }>;
  templates: LibTemplate[];
  activeTemplate: LibTemplate | null;
  filteredTemplates: LibTemplate[];
  query: string;
  debouncedQuery: string;
  onQueryChange: (query: string) => void;
  cardHandlers: LibraryCardActionHandlers;
  onNavigate: LibraryNavigate;
  onCreateMission: (projectId?: string, title?: string) => void;
  onCreateProject: () => void;
  onRenameProject: (project: LibProject) => void;
  onDeleteProject: (project: LibProject) => void;
  onOpenSharedAccounts: (missionId: string | null) => void;
  onUseTemplate: (template: LibTemplate) => void;
  onDeleteWorld: (worldId: string) => void;
  onDeleteWorldDirect?: (worldId: string) => boolean;
  account?: WorkbenchTopBarAccount;
  onPersistWorld: (world: WorkspaceWorldRecord, mode: "create" | "edit") => boolean;
  onAnnounce: (message: string) => void;
  onCreateDrone: () => void;
  onEditDrone: (drone: WorkspaceDroneProfile) => void;
  onDeleteDrone: (droneId: string) => void;
  onImportAIModel: () => void;
  onDeleteAIModel: (modelId: string) => void;
  onSaveAIModel: (modelId: string, details: { name: string; description: string }) => boolean;
  onGoHome: () => void;
}

export default function LibraryMainContent({
  section,
  sharedView,
  activeSharedProject,
  activeProject,
  workspaceName,
  workspaceId,
  canEditSharedModels,
  currentUserName,
  workspaceProjects,
  workspaceWorlds,
  workspaceDrones,
  droneProfileEditor,
  skytrackAIModels,
  workspaceAIModels,
  uploadedAIModels,
  sharedProjects,
  category,
  onCategoryChange,
  homeMissions,
  recentMissions,
  starredMissions,
  templates,
  activeTemplate,
  filteredTemplates,
  query,
  debouncedQuery,
  onQueryChange,
  cardHandlers,
  onNavigate,
  worldView,
  onCreateMission,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  onOpenSharedAccounts,
  onUseTemplate,
  onDeleteWorld,
  onDeleteWorldDirect,
  account,
  onPersistWorld,
  onAnnounce,
  onCreateDrone,
  onEditDrone,
  onDeleteDrone,
  onImportAIModel,
  onDeleteAIModel,
  onSaveAIModel,
  onGoHome,
}: LibraryMainContentProps) {
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const previewTemplate = templates.find((template) => template.id === previewTemplateId) ?? null;
  const label = sharedView
    ? "Shared accounts"
    : activeSharedProject
      ? "Shared project detail"
      : activeProject
        ? "Project detail"
        : droneProfileEditor.editor
          ? "Drone editor"
          : section === "home"
            ? "Home"
            : "Library";
  const immersiveWorldWorkspace = worldView?.mode === "detail" || worldView?.mode === "edit";

  return (
    <section
      className={`ms-route-content [view-transition-name:ms-route-content] min-h-0 flex-[1_1_auto] min-w-0 ${immersiveWorldWorkspace ? "overflow-hidden" : "overflow-y-auto overscroll-contain"} flex flex-col gap-0`}
      data-section={section}
      aria-label={immersiveWorldWorkspace ? "World workspace" : label}
    >
      {sharedView ? (
        <SharedAccountsPage
          missionName={sharedView.mission}
          projectName={sharedView.project}
          onBack={() => onOpenSharedAccounts(null)}
        />
      ) : activeSharedProject ? (
        <SharedProjectPage project={activeSharedProject} />
      ) : activeProject ? (
        <ProjectDetailPage
          project={activeProject}
          onCreateMission={onCreateMission}
          onRenameProject={onRenameProject}
          onDeleteProject={onDeleteProject}
          cardHandlers={cardHandlers}
          currentUserName={currentUserName}
          worlds={workspaceWorlds}
        />
      ) : section === "home" ? (
        <HomePage
          missions={homeMissions}
          templates={templates}
          currentUserName={currentUserName}
          cardHandlers={cardHandlers}
          worlds={workspaceWorlds}
          onViewAll={() => onNavigate("templates", null)}
          onOpenTemplate={setPreviewTemplateId}
          onCreateMission={() => onCreateMission()}
        />
      ) : section === "download" ? (
        <DownloadPage />
      ) : section === "recent" ? (
        <RecentPage
          missions={recentMissions}
          cardHandlers={cardHandlers}
          currentUserName={currentUserName}
          worlds={workspaceWorlds}
        />
      ) : section === "projects" ? (
        <ProjectsPage
          workspaceName={workspaceName}
          projects={workspaceProjects}
          cardHandlers={cardHandlers}
          onCreateProject={onCreateProject}
        />
      ) : section === "worlds" ? (
        <WorldsRoutePage
          worldView={worldView}
          workspaceName={workspaceName}
          workspaceId={workspaceId}
          currentUserName={currentUserName}
          projects={workspaceProjects}
          worlds={workspaceWorlds}
          account={account}
          persistWorld={onPersistWorld}
          removeWorld={onDeleteWorld}
          onDeleteWorldDirect={onDeleteWorldDirect}
          onOpenMission={cardHandlers.openMission}
          onOpenProject={cardHandlers.openProject}
          onAnnounce={onAnnounce}
          onNavigate={onNavigate}
        />
      ) : section === "drones" ? (
        <DronesRoutePage
          workspaceName={workspaceName}
          currentUserName={currentUserName}
          drones={workspaceDrones}
          editor={droneProfileEditor.editor}
          onCreate={onCreateDrone}
          onEdit={onEditDrone}
          onDelete={onDeleteDrone}
          onCancel={droneProfileEditor.onCancel}
          onSave={droneProfileEditor.onSave}
        />
      ) : section === "starred" ? (
        <StarredPage
          missions={starredMissions}
          cardHandlers={cardHandlers}
          currentUserName={currentUserName}
          worlds={workspaceWorlds}
        />
      ) : section === "shared" ? (
        <SharedWithMePage projects={sharedProjects} cardHandlers={cardHandlers} />
      ) : section === "templates" ? (
        <TemplatesPage
          activeTemplate={activeTemplate}
          templates={filteredTemplates}
          query={query}
          debouncedQuery={debouncedQuery}
          onQueryChange={onQueryChange}
          onUseTemplate={onUseTemplate}
          onOpenTemplate={setPreviewTemplateId}
        />
      ) : section === "learn" ? (
        <LearnPage />
      ) : section === "aimodels" ? (
        <AIModelsPage
          workspaceName={workspaceName}
          canEditSharedModels={canEditSharedModels}
          currentUserName={currentUserName}
          skytrackModels={skytrackAIModels}
          workspaceModels={workspaceAIModels}
          uploadedModels={uploadedAIModels}
          category={category}
          onCategoryChange={onCategoryChange}
          onImport={onImportAIModel}
          onDelete={onDeleteAIModel}
          onSave={onSaveAIModel}
        />
      ) : section === "logs" ? (
        <ContentPageLayout
          titleId="ms-lib-logs-title"
          header={
            <PageHeader
              className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 p-6"
              data-testid="ms-lib-page-header-row"
              title={
                <span id="ms-lib-logs-title" data-testid="ms-lib-page-header-copy">
                  Log analysis
                </span>
              }
            />
          }
        >
          <LogAnalysisPageContent />
        </ContentPageLayout>
      ) : (
        <ContentPageLayout
          titleId="ms-lib-placeholder-title"
          sectionClassName="ms-placeholder max-w-130 border border-border rounded-(--radius) bg-card py-5 px-5.5 flex flex-col gap-2"
          header={
            <PageHeader
              className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 p-6"
              data-testid="ms-lib-page-header-row"
              title={
                <span id="ms-lib-placeholder-title" data-testid="ms-lib-page-header-copy">
                  {section}
                </span>
              }
            />
          }
        >
          <p className="ms-hint m-0 text-xs text-muted-foreground leading-[1.5]">
            No {section.toLowerCase()} available.
          </p>
          <Button size="sm" variant="outline" onClick={onGoHome}>
            Back to Home
          </Button>
        </ContentPageLayout>
      )}
      <Dialog
        open={previewTemplate !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewTemplateId(null);
        }}
      >
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup
            aria-label="Mission template preview"
            className="max-h-[min(90dvh,100%)] overflow-y-auto sm:max-w-3xl"
            data-testid="ms-lib-template-preview-dialog"
          >
            {previewTemplate ? (
              <>
                <DialogHeader>
                  <DialogTitle>{previewTemplate.title}</DialogTitle>
                  <DialogDescription>{previewTemplate.desc}</DialogDescription>
                </DialogHeader>
                <div className="relative aspect-video overflow-hidden rounded-(--radius) border border-border bg-muted">
                  <img
                    src={getTemplateThumbnail(previewTemplate.id)}
                    alt=""
                    className="absolute inset-0 size-full object-cover"
                  />
                </div>
                <TemplateAttribution byline={previewTemplate.byline} />
                <DialogFooter>
                  <DialogClose size="default">Close</DialogClose>
                  <Button
                    size="default"
                    onClick={() => {
                      onUseTemplate(previewTemplate);
                      setPreviewTemplateId(null);
                    }}
                  >
                    Use template
                  </Button>
                </DialogFooter>
              </>
            ) : null}
          </DialogPopup>
        </DialogPortal>
      </Dialog>
    </section>
  );
}
