import type { Dispatch, SetStateAction } from "react";
import { Button } from "skytrack-ui/button";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogPortal,
  AlertDialogTitle,
} from "skytrack-ui/alert-dialog";
import { TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import { ContentPageHeader, ContentPageLayout } from "@/ui/layout/content-page-layout";
import {
  getDronePayloads,
  withDronePayloads,
  validateDroneGeometry,
  type DroneGeometry,
} from "@/domain/drone-geometry";
import {
  DEFAULT_DRONE_ONBOARDING_DATA,
  type DroneOnboardingData,
  type DroneSensorProfile,
} from "@/domain/drone-onboarding";
import { resolveDroneProfileThumbnail } from "@/features/library/database/bundled-drone-assets";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import {
  DroneGeometryFields,
  DronePayloadFields,
  type DroneSizeClass,
  type DroneProfileSource,
} from "./drone-geometry-fields";
import { DroneOnboardingFields } from "./drone-onboarding-fields";
import { DronePreviewPanel } from "./drone-preview-panel";
import { DroneArchetypeContext } from "@/features/library/drone-profile/preview/drone-preview";
import { DroneFlightTuningFields, DroneManualPidFields } from "./drone-tuning-fields";
import type { QuadArchetypeId, QuadArchetypeShape } from "./quad-drone-archetypes";

export function DroneProfileEditorLayout({
  pageTitle,
  formError,
  onCancel,
  onSave,
  mode,
  draft,
  geometry,
  geometryErrors,
  patchGeometry,
  patchDraft,
  archetypeId,
  classSize,
  profileSource,
  handleProfileSourceChange,
  requestStartingProfile,
  applyClassSize,
  importProfile,
  patchOnboarding,
  addSensor,
  removeSensor,
  patchSensor,
  massKg,
  setFormError,
  appearanceGlbSourceBytes,
  appearanceGlbRotationDegrees,
  setAppearanceGlbSourceBytes,
  setAppearanceGlbRotationDegrees,
  onAppearanceGlbImport,
  onAppearanceGlbRotationChange,
  onAppearanceGlbThumbnailChange,
  setResetKey,
  hasCustomEdits,
  previewShape,
  previewGeometry,
  geometryValid,
  payloadMassKg,
  thrustRatio,
  view,
  setView,
  resetKey,
  onboardingRecordId,
}: {
  pageTitle: string;
  formError: string;
  onCancel: () => void;
  onSave: () => void;
  mode: "create" | "edit";
  draft: WorkspaceDroneProfile;
  geometry: DroneGeometry;
  geometryErrors: ReturnType<typeof validateDroneGeometry>;
  patchGeometry: (patch: Partial<DroneGeometry>) => void;
  patchDraft: (patch: Partial<WorkspaceDroneProfile>) => void;
  archetypeId: QuadArchetypeId;
  classSize: DroneSizeClass;
  profileSource: DroneProfileSource;
  handleProfileSourceChange: (source: DroneProfileSource) => void;
  requestStartingProfile: (archetypeId: QuadArchetypeId) => void;
  applyClassSize: (sizeClass: DroneSizeClass) => void;
  importProfile: (file: File) => Promise<void>;
  patchOnboarding: (patch: Partial<DroneOnboardingData>) => void;
  addSensor: () => void;
  removeSensor: (id: string) => void;
  patchSensor: (sensor: DroneSensorProfile) => void;
  massKg: number;
  setFormError: Dispatch<SetStateAction<string>>;
  appearanceGlbSourceBytes: Uint8Array | null;
  appearanceGlbRotationDegrees: number;
  setAppearanceGlbSourceBytes: Dispatch<SetStateAction<Uint8Array | null>>;
  setAppearanceGlbRotationDegrees: Dispatch<SetStateAction<number>>;
  onAppearanceGlbImport?: (
    thumbnailDataUrl: string,
    fileName: string,
    sourceBytes: Uint8Array,
    rotationDegrees: number,
  ) => void;
  onAppearanceGlbRotationChange?: (rotationDegrees: number) => void;
  onAppearanceGlbThumbnailChange?: (thumbnailDataUrl: string, rotationDegrees: number) => void;
  setResetKey: Dispatch<SetStateAction<number>>;
  hasCustomEdits: boolean;
  previewShape: QuadArchetypeShape | null;
  previewGeometry: DroneGeometry;
  geometryValid: boolean;
  payloadMassKg: number;
  thrustRatio: number;
  view: "isometric" | "top" | "front";
  setView: Dispatch<SetStateAction<"isometric" | "top" | "front">>;
  resetKey: number;
  onboardingRecordId: (prefix: string) => string;
}) {
  return (
    <ContentPageLayout
      titleId="ms-drone-editor-title"
      sectionClassName="grid min-w-0 grid-cols-1 gap-0 bg-(--canvas) xl:grid-cols-[minmax(0,1fr)_minmax(24rem,0.8fr)] p-0!"
      header={
        <ContentPageHeader
          title={pageTitle}
          titleId="ms-drone-editor-title"
          testId="ms-drone-editor-header"
          className="p-6 pb-0"
          actions={
            <div className="inline-flex items-center justify-end gap-2 shrink-0">
              {formError && (
                <span role="status" aria-live="polite" className="text-sm text-destructive">
                  {formError}
                </span>
              )}
              <Button type="button" variant="secondary" onClick={onCancel}>
                Cancel
              </Button>
              <Button type="button" variant="default" onClick={onSave}>
                Save
              </Button>
            </div>
          }
          variant="tabs"
        >
          <TabsList aria-label="Drone editor sections" className="border-0">
            <TabsTab value="geometry">Geometry</TabsTab>
            <TabsTab value="payloads">Payloads &amp; sensors</TabsTab>
            <TabsTab value="appearance">Appearance</TabsTab>
            {/* Temporarily hidden tabs. Keep their panels and tab state for re-enabling. */}
          </TabsList>
        </ContentPageHeader>
      }
    >
      <div className="order-last min-w-0 min-h-0 h-full xl:order-none xl:col-start-1 xl:row-start-1">
        <TabsPanel value="geometry" className="flex flex-col gap-4 p-6">
          <DroneGeometryFields
            geometry={geometry}
            displayName={draft.name}
            archetypeId={mode === "create" ? archetypeId : undefined}
            classSize={classSize}
            profileSource={mode === "create" ? profileSource : undefined}
            errors={geometryErrors}
            onPatch={patchGeometry}
            onPatchProfile={patchDraft}
            onProfileSourceChange={mode === "create" ? handleProfileSourceChange : undefined}
            onArchetypeChange={mode === "create" ? requestStartingProfile : undefined}
            onClassSizeChange={mode === "create" ? applyClassSize : undefined}
            onImportProfile={mode === "create" ? importProfile : undefined}
          />
        </TabsPanel>
        <TabsPanel value="payloads" className="flex flex-col gap-4 p-6">
          <DronePayloadFields
            geometry={geometry}
            errors={geometryErrors}
            onAddPayload={() =>
              patchGeometry(
                withDronePayloads(geometry, [
                  ...getDronePayloads(geometry),
                  {
                    id: onboardingRecordId("payload"),
                    name: `Payload ${getDronePayloads(geometry).length + 1}`,
                    description: "",
                    massKg: 0.2,
                    boxX: 0.1,
                    boxY: 0.08,
                    boxZ: 0.055,
                    positionX: 0,
                    positionY: 0,
                    positionZ: -0.08,
                  },
                ]),
              )
            }
            onRemovePayload={(index) =>
              patchGeometry(
                withDronePayloads(
                  geometry,
                  getDronePayloads(geometry).filter((_payload, payloadIndex) => payloadIndex !== index),
                ),
              )
            }
            onPatchPayload={(index, patch) =>
              patchGeometry(
                withDronePayloads(
                  geometry,
                  getDronePayloads(geometry).map((payload, payloadIndex) =>
                    payloadIndex === index ? { ...payload, ...patch } : payload,
                  ),
                ),
              )
            }
          />
          <DroneOnboardingFields
            section="sensors"
            data={draft.onboarding ?? DEFAULT_DRONE_ONBOARDING_DATA}
            totalMassKg={massKg}
            onPatch={patchOnboarding}
            onAddSensor={addSensor}
            onRemoveSensor={removeSensor}
            onPatchSensor={patchSensor}
          />
        </TabsPanel>
        <TabsPanel value="calibration" className="flex flex-col gap-4 p-6">
          <DroneOnboardingFields
            section="calibration"
            data={draft.onboarding ?? DEFAULT_DRONE_ONBOARDING_DATA}
            totalMassKg={massKg}
            onPatch={patchOnboarding}
            onAddSensor={addSensor}
            onRemoveSensor={removeSensor}
            onPatchSensor={patchSensor}
          />
        </TabsPanel>
        <TabsPanel value="appearance" className="flex flex-col gap-4 p-6">
          <DroneOnboardingFields
            section="appearance"
            data={draft.onboarding ?? DEFAULT_DRONE_ONBOARDING_DATA}
            totalMassKg={massKg}
            onPatch={patchOnboarding}
            onAddSensor={addSensor}
            onRemoveSensor={removeSensor}
            onPatchSensor={patchSensor}
            appearanceMode={draft.appearanceMode ?? "generated-8-bit"}
            appearanceGlbThumbnailDataUrl={resolveDroneProfileThumbnail({ ...draft, thumbnailDataUrl: undefined })}
            appearanceGlbFileName={draft.appearanceGlbFileName}
            appearanceGlbSourceBytes={appearanceGlbSourceBytes}
            appearanceGlbRotationDegrees={appearanceGlbRotationDegrees}
            onAppearanceModeChange={(appearanceMode) => {
              patchDraft({ appearanceMode });
              setFormError("");
            }}
            onAppearanceGlbImport={(
              appearanceGlbThumbnailDataUrl,
              appearanceGlbFileName,
              sourceBytes,
              rotationDegrees,
            ) => {
              if (onAppearanceGlbImport) {
                onAppearanceGlbImport(
                  appearanceGlbThumbnailDataUrl,
                  appearanceGlbFileName,
                  sourceBytes,
                  rotationDegrees,
                );
                return;
              }
              setAppearanceGlbSourceBytes(sourceBytes);
              setAppearanceGlbRotationDegrees(rotationDegrees);
              patchDraft({
                appearanceMode: "imported-glb",
                appearanceGlbThumbnailDataUrl,
                appearanceGlbFileName,
                appearanceGlbRotationDegrees: rotationDegrees,
              });
              setFormError("");
            }}
            onAppearanceGlbRotationChange={(rotationDegrees) => {
              if (onAppearanceGlbRotationChange) {
                onAppearanceGlbRotationChange(rotationDegrees);
                return;
              }
              setAppearanceGlbRotationDegrees(rotationDegrees);
              setResetKey((key) => key + 1);
            }}
            onAppearanceGlbThumbnailChange={onAppearanceGlbThumbnailChange}
          />
        </TabsPanel>
        <TabsPanel value="flight-tuning" className="flex flex-col gap-4 p-6">
          <DroneFlightTuningFields currentStep={mode === "create" ? 0 : hasCustomEdits ? 1 : 2} />
        </TabsPanel>
        <TabsPanel value="manual-pid" className="flex flex-col gap-4 p-6">
          <DroneManualPidFields
            gains={draft.onboarding?.manualPid ?? DEFAULT_DRONE_ONBOARDING_DATA.manualPid}
            onChange={(manualPid) => patchOnboarding({ manualPid })}
          />
        </TabsPanel>
      </div>
      <DroneArchetypeContext.Provider value={previewShape}>
        <DronePreviewPanel
          geometry={previewGeometry}
          sensors={draft.onboarding?.sensors ?? DEFAULT_DRONE_ONBOARDING_DATA.sensors}
          geometryValid={geometryValid}
          massKg={massKg}
          payloadMassKg={payloadMassKg}
          thrustRatio={thrustRatio}
          view={view}
          setView={setView}
          resetKey={resetKey}
          setResetKey={setResetKey}
          appearanceMode={draft.appearanceMode ?? "generated-8-bit"}
          glbSourceBytes={appearanceGlbSourceBytes}
          glbRotationDegrees={appearanceGlbRotationDegrees}
        />
      </DroneArchetypeContext.Provider>
    </ContentPageLayout>
  );
}

export function DroneReplaceDraftDialog({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <AlertDialogPortal>
        <AlertDialogBackdrop />
        <AlertDialogPopup variant="warning">
          <AlertDialogHeader>
            <AlertDialogTitle>Replace the current draft?</AlertDialogTitle>
            <AlertDialogDescription>
              The selected starting profile will replace your current form values.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>Keep editing</AlertDialogClose>
            <Button onClick={onConfirm}>Replace draft</Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialogPortal>
    </AlertDialog>
  );
}
