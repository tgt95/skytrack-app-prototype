import { useEffect, useMemo, useState } from "react";
import { Button } from "skytrack-ui/button";
import { PageHeader } from "skytrack-ui/page-header";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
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
import { LibraryPageLayout } from "@/features/library/cards/library-presentation";
import {
  DEFAULT_DRONE_GEOMETRY,
  droneGeometryMass,
  droneGeometryThrustRatio,
  getDronePayloads,
  validateDroneGeometry,
  withDronePayloads,
  type DroneGeometry,
} from "@/domain/drone-geometry";
import {
  DEFAULT_DRONE_ONBOARDING_DATA,
  type DroneOnboardingData,
  type DroneSensorProfile,
} from "@/domain/drone-onboarding";
import {
  newDroneProfile,
  type WorkspaceDroneProfile,
} from "@/features/library/database/drone-store";
import {
  DroneGeometryFields,
  DronePayloadFields,
  type DroneSizeClass,
  type DroneProfileSource,
} from "./drone-geometry-fields";
import { DroneOnboardingFields } from "./drone-onboarding-fields";
import { DronePreviewPanel } from "./drone-preview-panel";
import { DroneArchetypeContext } from "./preview/drone-preview";
import {
  DroneFlightTuningFields,
  DroneManualPidFields,
} from "./drone-tuning-fields";
import {
  applyQuadArchetype,
  resolveQuadArchetypeShape,
  type QuadArchetypeId,
} from "./quad-drone-archetypes";
import { readDroneProfileImport } from "./drone-profile-import";

const CLASS_SIZE_SPECS: Record<
  DroneSizeClass,
  {
    frameSizeMm: number;
    baseMassKg: number;
    maxRpm: number;
    thrustPerRotorN: number;
    dimensions: Pick<
      DroneGeometry,
      | "bodyX"
      | "bodyY"
      | "bodyZ"
      | "hubX"
      | "hubY"
      | "rotorZ"
      | "propellerDiameter"
      | "gearX"
      | "gearY"
      | "gearZ"
      | "skidSpacing"
    >;
  }
> = {
  small: {
    frameSizeMm: 65,
    baseMassKg: 0.035,
    maxRpm: 92500,
    thrustPerRotorN: 0.26,
    dimensions: {
      bodyX: 0.018803,
      bodyY: 0.018803,
      bodyZ: 0.010446,
      hubX: 0.022981,
      hubY: 0.022981,
      rotorZ: 0.008357,
      propellerDiameter: 0.02507,
      gearX: 0.031338,
      gearY: 0.002089,
      gearZ: 0.002089,
      skidSpacing: 0.02507,
    },
  },
  medium: {
    frameSizeMm: 225,
    baseMassKg: 0.514,
    maxRpm: 38850,
    thrustPerRotorN: 15.7,
    dimensions: {
      bodyX: 0.065086,
      bodyY: 0.065086,
      bodyZ: 0.036159,
      hubX: 0.07955,
      hubY: 0.07955,
      rotorZ: 0.028927,
      propellerDiameter: 0.086781,
      gearX: 0.108477,
      gearY: 0.007232,
      gearZ: 0.007232,
      skidSpacing: 0.086781,
    },
  },
  large: {
    frameSizeMm: 450,
    baseMassKg: 1.35,
    maxRpm: 13616,
    thrustPerRotorN: 4,
    dimensions: {
      bodyX: 0.130172,
      bodyY: 0.130172,
      bodyZ: 0.072318,
      hubX: 0.159099,
      hubY: 0.159099,
      rotorZ: 0.057854,
      propellerDiameter: 0.173563,
      gearX: 0.216953,
      gearY: 0.014464,
      gearZ: 0.014464,
      skidSpacing: 0.173563,
    },
  },
};

function geometryForBlankClass(
  sizeClass: DroneSizeClass,
  currentGeometry: DroneGeometry,
) {
  const classSpec = CLASS_SIZE_SPECS[sizeClass];

  return {
    classSpec,
    geometry: {
      ...structuredClone(DEFAULT_DRONE_GEOMETRY),
      ...classSpec.dimensions,
      baseMassKg: classSpec.baseMassKg,
      maxRpm: classSpec.maxRpm,
      thrustPerRotorN: classSpec.thrustPerRotorN,
      payload: currentGeometry.payload,
      additionalPayloads: currentGeometry.additionalPayloads,
      advancedMotor: currentGeometry.advancedMotor,
    },
  };
}

type EditorTab =
  | "geometry"
  | "payloads"
  | "calibration"
  | "appearance"
  | "flight-tuning"
  | "manual-pid";
const EDITOR_TABS: readonly EditorTab[] = [
  "geometry",
  "payloads",
  "calibration",
  "appearance",
  "flight-tuning",
  "manual-pid",
];

function isEditorTab(value: string): value is EditorTab {
  return EDITOR_TABS.includes(value as EditorTab);
}

function onboardingRecordId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function DroneProfileEditorPage({
  mode,
  profile,
  onCancel,
  onSave,
}: {
  mode: "create" | "edit";
  profile: WorkspaceDroneProfile | null;
  onCancel: () => void;
  onSave: (profile: WorkspaceDroneProfile) => void;
}) {
  const [draft, setDraft] = useState<WorkspaceDroneProfile | null>(profile);
  const [geometry, setGeometry] = useState<DroneGeometry>(
    profile?.geometry ?? DEFAULT_DRONE_GEOMETRY,
  );
  const [lastValidGeometry, setLastValidGeometry] = useState<DroneGeometry>(
    () => {
      const initial = profile?.geometry ?? DEFAULT_DRONE_GEOMETRY;
      return Object.keys(validateDroneGeometry(initial)).length === 0
        ? initial
        : DEFAULT_DRONE_GEOMETRY;
    },
  );
  const [tab, setTab] = useState<EditorTab>("geometry");
  const [view, setView] = useState<"isometric" | "top" | "front">("isometric");
  const [appearanceGlbSourceBytes, setAppearanceGlbSourceBytes] =
    useState<Uint8Array | null>(null);
  const [appearanceGlbRotationDegrees, setAppearanceGlbRotationDegrees] =
    useState(90);
  const [resetKey, setResetKey] = useState(0);
  const [formError, setFormError] = useState("");
  const [archetypeId, setArchetypeId] = useState<QuadArchetypeId>(() => {
    return (
      resolveQuadArchetypeShape(profile?.profileCode ?? "") ??
      (mode === "create" ? "blank-legacy" : "custom")
    );
  });
  const [classSize, setClassSize] = useState<DroneSizeClass>("large");
  const [profileSource, setProfileSource] =
    useState<DroneProfileSource>("custom");
  const [hasCustomEdits, setHasCustomEdits] = useState(false);
  const [pendingArchetypeId, setPendingArchetypeId] =
    useState<QuadArchetypeId | null>(null);
  const [pendingProfileSource, setPendingProfileSource] =
    useState<DroneProfileSource | null>(null);

  useEffect(() => {
    setDraft(profile);
    const nextGeometry = profile?.geometry ?? { ...DEFAULT_DRONE_GEOMETRY };
    setGeometry(nextGeometry);
    if (Object.keys(validateDroneGeometry(nextGeometry)).length === 0) {
      setLastValidGeometry(nextGeometry);
    }
    setFormError("");
    setAppearanceGlbSourceBytes(null);
    setAppearanceGlbRotationDegrees(90);
    setArchetypeId(
      resolveQuadArchetypeShape(profile?.profileCode ?? "") ??
        (mode === "create" ? "blank-legacy" : "custom"),
    );
    setClassSize("large");
    setProfileSource("custom");
    setHasCustomEdits(false);
    setPendingArchetypeId(null);
    setPendingProfileSource(null);
  }, [profile]);

  const geometryErrors = useMemo(
    () => validateDroneGeometry(geometry),
    [geometry],
  );
  const geometryValid = Object.keys(geometryErrors).length === 0;
  const previewGeometry = geometryValid ? geometry : lastValidGeometry;
  const massKg = droneGeometryMass(previewGeometry);
  const payloadMassKg = getDronePayloads(previewGeometry).reduce(
    (sum, payload) => sum + payload.massKg,
    0,
  );
  const thrustRatio = droneGeometryThrustRatio(previewGeometry);
  const archetypeShape = useMemo(
    () => resolveQuadArchetypeShape(draft?.profileCode ?? ""),
    [draft?.profileCode],
  );
  const previewShape =
    mode === "create" && archetypeId === "blank-legacy"
      ? "blank-legacy"
      : archetypeShape;

  if (!draft) return null;

  const patchDraft = (patch: Partial<WorkspaceDroneProfile>) => {
    setHasCustomEdits(true);
    setDraft((current) => (current ? { ...current, ...patch } : current));
  };
  const patchOnboarding = (patch: Partial<DroneOnboardingData>) => {
    setHasCustomEdits(true);
    setDraft((current) =>
      current
        ? {
            ...current,
            onboarding: {
              ...DEFAULT_DRONE_ONBOARDING_DATA,
              ...current.onboarding,
              ...patch,
            },
          }
        : current,
    );
  };
  const patchGeometry = (patch: Partial<DroneGeometry>) => {
    setHasCustomEdits(true);
    const next = { ...geometry, ...patch };
    setGeometry(next);
    if (Object.keys(validateDroneGeometry(next)).length === 0)
      setLastValidGeometry(next);
    setFormError("");
  };
  const addSensor = () => {
    setHasCustomEdits(true);
    const defaultSensor = DEFAULT_DRONE_ONBOARDING_DATA.sensors[0];
    if (!defaultSensor) return;
    const sensor = {
      ...defaultSensor,
      id: onboardingRecordId("sensor"),
    };
    setDraft((current) =>
      current
        ? {
            ...current,
            onboarding: {
              ...DEFAULT_DRONE_ONBOARDING_DATA,
              ...current.onboarding,
              sensors: [...(current.onboarding?.sensors ?? []), sensor],
            },
          }
        : current,
    );
  };
  const removeSensor = (id: string) =>
    patchOnboarding({
      sensors: (draft.onboarding?.sensors ?? []).filter(
        (sensor) => sensor.id !== id,
      ),
    });
  const patchSensor = (sensor: DroneSensorProfile) =>
    patchOnboarding({
      sensors: (draft.onboarding?.sensors ?? []).map((current) =>
        current.id === sensor.id ? sensor : current,
      ),
    });
  const applyStartingProfile = (nextArchetypeId: QuadArchetypeId) => {
    if (!draft) return;
    const blank = newDroneProfile(draft.id, draft.workspaceId);
    const nextProfile =
      nextArchetypeId === "custom"
        ? blank
        : {
            ...applyQuadArchetype(blank, nextArchetypeId),
            onboarding: structuredClone(DEFAULT_DRONE_ONBOARDING_DATA),
          };
    nextProfile.appearanceMode = draft.appearanceMode ?? "generated-8-bit";
    nextProfile.appearanceGlbThumbnailDataUrl =
      draft.appearanceGlbThumbnailDataUrl;
    nextProfile.appearanceGlbFileName = draft.appearanceGlbFileName;
    const nextGeometry = nextProfile.geometry ?? { ...DEFAULT_DRONE_GEOMETRY };
    setDraft(nextProfile);
    setGeometry(nextGeometry);
    if (Object.keys(validateDroneGeometry(nextGeometry)).length === 0) {
      setLastValidGeometry(nextGeometry);
    }
    setArchetypeId(nextArchetypeId);
    setHasCustomEdits(false);
    setFormError("");
    setResetKey((key) => key + 1);
  };
  const requestStartingProfile = (nextArchetypeId: QuadArchetypeId) => {
    if (nextArchetypeId === archetypeId) return;
    if (hasCustomEdits) {
      setPendingArchetypeId(nextArchetypeId);
      return;
    }
    applyStartingProfile(nextArchetypeId);
  };
  const handleProfileSourceChange = (source: DroneProfileSource) => {
    if (source === "catalog") {
      setProfileSource(source);
      return;
    }
    if (source === "custom" && archetypeId === "blank-legacy") {
      setProfileSource(source);
      if (profileSource === "class" && !hasCustomEdits) {
        applyStartingProfile("custom");
      }
      return;
    }
    if (hasCustomEdits) {
      setPendingProfileSource(source);
      setPendingArchetypeId("blank-legacy");
      return;
    }
    setProfileSource(source);
    if (source === "class") {
      applyClassSize("large");
      return;
    }
    applyStartingProfile("blank-legacy");
  };
  function applyClassSize(sizeClass: DroneSizeClass) {
    const classConfiguration = geometryForBlankClass(sizeClass, geometry);
    const { classSpec, geometry: nextGeometry } = classConfiguration;
    setClassSize(sizeClass);
    setArchetypeId("blank-legacy");
    setGeometry(nextGeometry);
    if (Object.keys(validateDroneGeometry(nextGeometry)).length === 0) {
      setLastValidGeometry(nextGeometry);
    }
    setDraft((current) =>
      current
        ? {
            ...current,
            profileCode: "blank-legacy",
            frameSizeMm: classSpec.frameSizeMm,
            maxPropDiameterIn: nextGeometry.propellerDiameter / 0.0254,
            geometry: nextGeometry,
          }
        : current,
    );
    setFormError("");
    setResetKey((key) => key + 1);
  }
  const importProfile = async (file: File) => {
    const imported = await readDroneProfileImport(file);
    const nextGeometry = structuredClone(imported.geometry);
    const frameSizeMm = 2000 * Math.hypot(nextGeometry.hubX, nextGeometry.hubY);
    setGeometry(nextGeometry);
    if (Object.keys(validateDroneGeometry(nextGeometry)).length === 0) {
      setLastValidGeometry(nextGeometry);
    }
    setDraft((current) =>
      current
        ? {
            ...current,
            name: imported.displayName,
            profileCode: "blank-legacy",
            frameSizeMm,
            maxPropDiameterIn: nextGeometry.propellerDiameter / 0.0254,
            geometry: nextGeometry,
            ...(imported.onboarding ? { onboarding: imported.onboarding } : {}),
          }
        : current,
    );
    setArchetypeId("blank-legacy");
    setProfileSource("custom");
    setHasCustomEdits(true);
    setFormError("");
    setResetKey((key) => key + 1);
  };
  const submit = () => {
    if (
      draft.appearanceMode === "imported-glb" &&
      !draft.appearanceGlbThumbnailDataUrl
    ) {
      setTab("appearance");
      setFormError("Choose a GLB model before saving this appearance.");
      return;
    }
    if (!draft.name.trim()) {
      setTab("geometry");
      setFormError("Enter a drone name before saving.");
      window.requestAnimationFrame(() =>
        document.querySelector<HTMLInputElement>("#ms-drone-name")?.focus(),
      );
      return;
    }
    if (!geometryValid) {
      const hasPayloadErrors = Object.keys(geometryErrors).some((key) =>
        key.startsWith("payload."),
      );
      setTab(hasPayloadErrors ? "payloads" : "geometry");
      setFormError("Fix the highlighted geometry fields before saving.");
      window.requestAnimationFrame(() =>
        document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus(),
      );
      return;
    }
    onSave({
      ...draft,
      name: draft.name.trim(),
      profileCode: draft.profileCode?.trim() ?? "",
      geometry,
      onboarding: draft.onboarding ?? DEFAULT_DRONE_ONBOARDING_DATA,
    });
  };

  const pageTitle =
    mode === "create" ? "Add drone" : `Edit ${profile?.name ?? draft.name}`;

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        const nextTab = String(value);
        if (isEditorTab(nextTab)) setTab(nextTab);
      }}
      className="w-full max-w-none gap-0"
    >
      <LibraryPageLayout
        titleId="ms-drone-editor-title"
        sectionClassName="grid min-w-0 grid-cols-1 gap-0 bg-(--canvas) xl:grid-cols-[minmax(0,1fr)_minmax(24rem,0.8fr)] p-0!"
        header={
          <PageHeader
            className="sticky top-0 z-20 p-6 pb-0"
            data-testid="ms-drone-editor-header"
            title={
              <span
                id="ms-drone-editor-title"
                data-testid="ms-lib-page-header-copy"
              >
                {pageTitle}
              </span>
            }
            toolbar={
              <div
                className="inline-flex items-center justify-end gap-2 shrink-0"
                data-testid="ms-lib-page-header-actions"
              >
                {formError && (
                  <span
                    role="status"
                    aria-live="polite"
                    className="text-sm text-destructive"
                  >
                    {formError}
                  </span>
                )}
                <Button type="button" variant="secondary" onClick={onCancel}>
                  Cancel
                </Button>
                <Button type="button" variant="default" onClick={submit}>
                  Save
                </Button>
              </div>
            }
          >
            <TabsList aria-label="Drone editor sections" className="border-0">
              <TabsTab value="geometry">Geometry</TabsTab>
              <TabsTab value="payloads">Payloads &amp; sensors</TabsTab>
              <TabsTab value="appearance">Appearance</TabsTab>
              {/* Temporarily hidden tabs. Keep their panels and tab state for re-enabling. */}
            </TabsList>
          </PageHeader>
        }
      >
        <div className="order-last min-w-0 min-h-0 h-full xl:order-none xl:col-start-1 xl:row-start-1">
          <TabsPanel value="geometry" className="flex flex-col gap-4 p-6">
            <DroneGeometryFields
              geometry={geometry}
              sensors={
                draft.onboarding?.sensors ??
                DEFAULT_DRONE_ONBOARDING_DATA.sensors
              }
              previewArchetype={previewShape}
              displayName={draft.name}
              archetypeId={mode === "create" ? archetypeId : undefined}
              classSize={classSize}
              profileSource={mode === "create" ? profileSource : undefined}
              errors={geometryErrors}
              onPatch={patchGeometry}
              onPatchProfile={patchDraft}
              onProfileSourceChange={
                mode === "create" ? handleProfileSourceChange : undefined
              }
              onArchetypeChange={
                mode === "create" ? requestStartingProfile : undefined
              }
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
                    getDronePayloads(geometry).filter(
                      (_payload, payloadIndex) => payloadIndex !== index,
                    ),
                  ),
                )
              }
              onPatchPayload={(index, patch) =>
                patchGeometry(
                  withDronePayloads(
                    geometry,
                    getDronePayloads(geometry).map((payload, payloadIndex) =>
                      payloadIndex === index
                        ? { ...payload, ...patch }
                        : payload,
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
              appearanceGlbThumbnailDataUrl={
                draft.appearanceGlbThumbnailDataUrl
              }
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
                setAppearanceGlbSourceBytes(sourceBytes);
                setAppearanceGlbRotationDegrees(rotationDegrees);
                patchDraft({
                  appearanceMode: "imported-glb",
                  appearanceGlbThumbnailDataUrl,
                  appearanceGlbFileName,
                });
                setFormError("");
              }}
              onAppearanceGlbRotationChange={(rotationDegrees) => {
                setAppearanceGlbRotationDegrees(rotationDegrees);
                setResetKey((key) => key + 1);
              }}
            />
          </TabsPanel>
          <TabsPanel value="flight-tuning" className="flex flex-col gap-4 p-6">
            <DroneFlightTuningFields
              currentStep={mode === "create" ? 0 : hasCustomEdits ? 1 : 2}
            />
          </TabsPanel>
          <TabsPanel value="manual-pid" className="flex flex-col gap-4 p-6">
            <DroneManualPidFields
              gains={
                draft.onboarding?.manualPid ??
                DEFAULT_DRONE_ONBOARDING_DATA.manualPid
              }
              onChange={(manualPid) => patchOnboarding({ manualPid })}
            />
          </TabsPanel>
        </div>
        <DroneArchetypeContext.Provider value={previewShape}>
          <DronePreviewPanel
            geometry={previewGeometry}
            sensors={
              draft.onboarding?.sensors ?? DEFAULT_DRONE_ONBOARDING_DATA.sensors
            }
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
      </LibraryPageLayout>
      <AlertDialog
        open={pendingArchetypeId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingArchetypeId(null);
            setPendingProfileSource(null);
          }
        }}
      >
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup>
            <AlertDialogHeader>
              <AlertDialogTitle>Replace the current draft?</AlertDialogTitle>
              <AlertDialogDescription>
                The selected starting profile will replace your current form
                values.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogClose render={<Button variant="outline" />}>
                Keep editing
              </AlertDialogClose>
              <Button
                onClick={() => {
                  if (pendingProfileSource === "class") {
                    setProfileSource("class");
                    applyClassSize("large");
                  } else if (pendingArchetypeId) {
                    applyStartingProfile(pendingArchetypeId);
                    if (pendingProfileSource)
                      setProfileSource(pendingProfileSource);
                  }
                  if (pendingProfileSource === "custom")
                    setProfileSource(pendingProfileSource);
                  setPendingArchetypeId(null);
                  setPendingProfileSource(null);
                }}
              >
                Replace draft
              </Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
    </Tabs>
  );
}
