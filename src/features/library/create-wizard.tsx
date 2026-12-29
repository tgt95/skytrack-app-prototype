/* Create Mission dialog: General → World → Drone. */

import { useState, type KeyboardEvent } from "react";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import { Tabs, TabsList, TabsTab } from "skytrack-ui/tabs";
import { WORLDS, type GeoOrigin, type MissionMapSceneLayer } from "@/domain/mission-model";
import { resolveWorld2DTerrainState, type World2DActiveTerrain } from "@/domain/world-2d-setup";
import type { MapDataFileRecord, MapTerrainLayer } from "@/features/map-data/map-data";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import type {
  WorkspaceMapDatasetRecord,
  WorkspaceWorldRecord,
} from "@/features/library/database/workspace-resources-store";
import { useWorld2DWizard } from "@/features/library/create-wizard/use-world-2d-wizard";
import { WorldStep } from "@/features/library/create-wizard/world-step";
import { DroneStep } from "@/features/library/create-wizard/drone-step";
import { GeneralStep } from "@/features/library/create-wizard/general-step";

export interface WizardResult {
  title: string;
  projectId: string;
  world: string;
  worldType: "2D" | "3D";
  worldId?: string;
  vehicle: string;
  droneId: string;
  origin?: GeoOrigin;
  terrainLayer?: MapTerrainLayer;
  coverageTerrainId?: string;
  mapSceneLayer?: MissionMapSceneLayer;
}

const STEPS = ["General", "World", "Drone"] as const;

function Stepper({ step, importMode }: { step: 1 | 2 | 3; importMode: boolean }) {
  return (
    <TabsList
      variant="line"
      width="full"
      className="relative pt-1 px-0 pb-0 flex items-center justify-center gap-0"
      aria-label="Create mission steps"
    >
      {STEPS.map((label, i) => {
        const n = (i + 1) as 1 | 2 | 3;
        return (
          <span key={label} className=" flex items-center flex-[0_0_auto]" data-testid="ms-wizard-step-slot">
            <TabsTab value={String(n)} disabled={importMode || n > step} aria-label={`Step ${n}: ${label}`}>
              <span
                className="inline-flex size-4.5 items-center justify-center rounded-full bg-muted text-xs font-bold text-muted-foreground data-[active]:bg-primary data-[active]:text-primary-foreground"
                data-active={n === step ? "" : undefined}
                aria-hidden="true"
                data-testid="ms-wizard-num"
              >
                {n}
              </span>
              <span data-testid="ms-wizard-label">{label}</span>
            </TabsTab>
            {n < STEPS.length ? (
              <span
                className=" block w-8 h-px my-0 mx-2.5 bg-(--border) flex-[0_0_auto]"
                aria-hidden="true"
                data-testid="ms-wizard-connector"
              />
            ) : null}
          </span>
        );
      })}
    </TabsList>
  );
}

export default function CreateMissionWizard({
  open,
  projects,
  drones,
  worlds,
  mapDatasets,
  onImportMapData,
  initialProjectId,
  initialTitle,
  workspaceId,
  persistWorld,
  onAnnounce,
  onClose,
  onSubmit,
}: {
  open: boolean;
  projects: { id: string; name: string }[];
  drones: WorkspaceDroneProfile[];
  worlds: WorkspaceWorldRecord[];
  mapDatasets: WorkspaceMapDatasetRecord[];
  onImportMapData: (name: string, files: MapDataFileRecord[]) => Promise<WorkspaceMapDatasetRecord>;
  initialProjectId: string;
  initialTitle: string;
  workspaceId: string;
  persistWorld: (world: WorkspaceWorldRecord, mode: "create" | "edit") => boolean;
  onAnnounce: (message: string) => void;
  onClose: () => void;
  onSubmit: (result: WizardResult) => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState(initialTitle);
  const [projectId, setProjectId] = useState(initialProjectId);
  const [worldType, setWorldType] = useState<"2D" | "3D">("2D");
  const [importingWorld] = useState(false);
  const [worldImportMessage, setWorldImportMessage] = useState<string | null>(null);
  const [world, setWorld] = useState<string>(WORLDS[0]);
  const [worldId, setWorldId] = useState("");
  const [droneId, setDroneId] = useState<string>(drones[0]?.id ?? "");
  const world2D = useWorld2DWizard({ wizardStep: step, worldType, mapDatasets });
  const selectedDrone = drones.find((drone) => drone.id === droneId);
  const worldsForType = worlds.filter(
    (worldProfile) =>
      worldProfile.status === "Sample" ||
      worldProfile.status === "Registered" ||
      (worldProfile.status === "Draft" && Boolean(worldProfile.glbAssetId)),
  );
  const canNext = title.trim() !== "" && projectId !== "";
  const canLeaveWorld =
    !world2D.draft.importMode && !importingWorld && (worldType === "2D" ? world2D.eligible : worldId !== "");

  const goNext = () => {
    if (world2D.draft.importMode) return;
    if (step === 1 && canNext) setStep(2);
    else if (step === 2 && canLeaveWorld) setStep(3);
  };
  const goBack = () => {
    if (world2D.draft.importMode) return;
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
  };
  const pickWorldType = (nextType: "2D" | "3D") => {
    if (world2D.draft.importMode) return;
    setWorldType(nextType);
    if (nextType === "2D") {
      setWorld(WORLDS[0]);
      setWorldId("");
      return;
    }
    const selected = worldsForType.find((item) => item.id === worldId) ?? worldsForType[0];
    setWorld(selected?.name ?? "");
    setWorldId(selected?.id ?? "");
  };
  const selectWorld = (id: string) => {
    const selected = worldsForType.find((item) => item.id === id);
    setWorldId(id);
    if (selected) setWorld(selected.name);
  };

  const doCreate = () => {
    if (!canNext || !selectedDrone || !canLeaveWorld) return;
    let activeTerrain: World2DActiveTerrain | null = null;
    if (worldType === "2D" && world2D.draft.origin) {
      activeTerrain = resolveWorld2DTerrainState(
        world2D.draft.selectedMapDem,
        world2D.draft.independentTerrain,
        world2D.draft.origin,
        world2D.draft.radiusM,
      ).active;
      if (!world2D.eligible) return;
    }
    onSubmit({
      title: title.trim(),
      projectId,
      world,
      worldType,
      ...(worldType === "3D" && worldId ? { worldId } : {}),
      vehicle: selectedDrone.name,
      droneId: selectedDrone.id,
      ...(worldType === "2D" && world2D.draft.origin ? { origin: world2D.draft.origin } : {}),
      ...(worldType === "2D" && world2D.draft.mapSceneLayer ? { mapSceneLayer: world2D.draft.mapSceneLayer } : {}),
      ...(activeTerrain?.source === "map-dem" || activeTerrain?.source === "upload"
        ? { terrainLayer: activeTerrain.layer }
        : {}),
      ...(activeTerrain?.source === "gedtm30" ? { coverageTerrainId: activeTerrain.coverageId } : {}),
    });
  };

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key !== "Enter" ||
      event.defaultPrevented ||
      world2D.draft.importMode ||
      step !== 2 ||
      worldType !== "2D" ||
      !(event.target instanceof HTMLInputElement) ||
      event.target.type !== "text" ||
      !event.target.closest('[data-testid="world-step-location"]')
    ) {
      return;
    }
    event.preventDefault();
    if (canLeaveWorld) setStep(3);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(value: boolean) => {
        if (!value && !world2D.draft.importMode) onClose();
      }}
    >
      <DialogPortal>
        <DialogBackdrop />
        <DialogPopup
          aria-label="Create mission"
          onKeyDown={handleDialogKeyDown}
          className={`flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden transition-[top,scale,opacity,max-width,height] duration-200 ease-out motion-reduce:transition-none ${step === 2 && worldType === "2D" ? "sm:max-w-5xl lg:h-[min(92dvh,56rem)]" : ""}`}
        >
          <DialogHeader className="shrink-0">
            <DialogTitle>Create mission</DialogTitle>
          </DialogHeader>
          <Tabs
            value={String(step)}
            onValueChange={(value) => {
              if (world2D.draft.importMode) return;
              const nextStep = Number(value);
              if (Number.isInteger(nextStep) && nextStep >= 1 && nextStep < step) setStep(nextStep as 1 | 2 | 3);
            }}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            data-testid="ms-wizard-tabs"
          >
            <div className="shrink-0">
              <Stepper step={step} importMode={world2D.draft.importMode} />
            </div>
            <GeneralStep
              title={title}
              onTitleChange={setTitle}
              onNext={goNext}
              projects={projects}
              projectId={projectId}
              onProjectChange={setProjectId}
            />
            <WorldStep
              wizardStep={step}
              worldType={worldType}
              onWorldTypeChange={pickWorldType}
              worlds={worldsForType}
              worldId={worldId}
              onWorldSelect={selectWorld}
              workspaceId={workspaceId}
              persistWorld={persistWorld}
              onWorldImported={(imported) => {
                setWorldType("3D");
                setWorld(imported.name);
                setWorldId(imported.id);
                setWorldImportMessage(`${imported.name} imported and selected.`);
              }}
              importingWorld={importingWorld}
              worldImportMessage={worldImportMessage}
              onAnnounce={onAnnounce}
              mapDatasets={mapDatasets}
              onImportMapData={onImportMapData}
              world2D={world2D}
            />
            <DroneStep drones={drones} droneId={droneId} onDroneSelect={setDroneId} />
          </Tabs>
          <DialogFooter className="flex-row flex-wrap items-center justify-end shrink-0" data-testid="ms-wizard-footer">
            <span className="mr-auto flex items-center gap-2" data-testid="ms-wizard-footer-start">
              {!world2D.draft.importMode && step > 1 ? (
                <Button variant="outline" onClick={goBack} aria-label={`Back to step ${step - 1}`} size="default">
                  <ArrowLeftIcon aria-hidden="true" /> Back
                </Button>
              ) : null}
            </span>
            <span className="flex items-center gap-2" data-testid="ms-wizard-footer-end">
              {!world2D.draft.importMode ? (
                <>
                  <DialogClose variant="outline" size="default">
                    Cancel
                  </DialogClose>
                  {step < 3 ? (
                    <Button
                      variant="default"
                      disabled={step === 1 ? !canNext : !canLeaveWorld}
                      onClick={goNext}
                      size="default"
                    >
                      Next
                    </Button>
                  ) : (
                    <Button
                      variant="default"
                      disabled={!canNext || !selectedDrone || !canLeaveWorld}
                      onClick={doCreate}
                      size="default"
                    >
                      Create mission
                    </Button>
                  )}
                </>
              ) : null}
            </span>
          </DialogFooter>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
