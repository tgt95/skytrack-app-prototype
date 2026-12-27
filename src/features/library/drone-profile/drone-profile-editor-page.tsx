import { useEffect, useMemo, useState } from "react";
import { Tabs } from "skytrack-ui/tabs";
import {
  DEFAULT_DRONE_GEOMETRY,
  droneGeometryMass,
  droneGeometryThrustRatio,
  getDronePayloads,
  validateDroneGeometry,
  type DroneGeometry,
} from "@/domain/drone-geometry";
import {
  DEFAULT_DRONE_ONBOARDING_DATA,
  type DroneOnboardingData,
  type DroneSensorProfile,
} from "@/domain/drone-onboarding";
import { newDroneProfile, type WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import { useDroneAppearanceGlb } from "./use-drone-appearance-glb";
import { type DroneSizeClass, type DroneProfileSource } from "./drone-geometry-fields";
import { applyQuadArchetype, resolveQuadArchetypeShape, type QuadArchetypeId } from "./quad-drone-archetypes";
import { readDroneProfileImport } from "./drone-profile-import";
import { DroneProfileEditorLayout, DroneReplaceDraftDialog } from "./drone-profile-editor-layout";
import { geometryForBlankClass } from "./drone-profile-class-sizes";
import type { WorkbenchTopBarAccount } from "@/ui/layout/workbench-chrome";

type EditorTab = "geometry" | "payloads" | "calibration" | "appearance" | "flight-tuning" | "manual-pid";
const EDITOR_TABS = new Set<EditorTab>([
  "geometry",
  "payloads",
  "calibration",
  "appearance",
  "flight-tuning",
  "manual-pid",
]);

function onboardingRecordId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function DroneProfileEditorPage({
  mode,
  profile,
  onCancel,
  onSave,
  account,
}: {
  mode: "create" | "edit" | "detail";
  profile: WorkspaceDroneProfile | null;
  onCancel: () => void;
  onSave: (profile: WorkspaceDroneProfile) => void;
  account?: WorkbenchTopBarAccount;
}) {
  const [draft, setDraft] = useState<WorkspaceDroneProfile | null>(profile);
  const [geometry, setGeometry] = useState<DroneGeometry>(profile?.geometry ?? DEFAULT_DRONE_GEOMETRY);
  const [lastValidGeometry, setLastValidGeometry] = useState<DroneGeometry>(() => {
    const initial = profile?.geometry ?? DEFAULT_DRONE_GEOMETRY;
    return Object.keys(validateDroneGeometry(initial)).length === 0 ? initial : DEFAULT_DRONE_GEOMETRY;
  });
  const [tab, setTab] = useState<EditorTab>("geometry");
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorWidth, setInspectorWidth] = useState(580);
  const [view, setView] = useState<"isometric" | "top" | "front">("isometric");
  const patchDraft = (patch: Partial<WorkspaceDroneProfile>) => {
    setHasCustomEdits(true);
    setDraft((current) => (current ? { ...current, ...patch } : current));
  };
  const appearanceGlb = useDroneAppearanceGlb(profile, {
    patchDraft,
    clearError: () => setFormError(""),
    bumpResetKey: () => setResetKey((key) => key + 1),
  });
  const [isSaving, setIsSaving] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [formError, setFormError] = useState("");
  const [archetypeId, setArchetypeId] = useState<QuadArchetypeId>(() => {
    return resolveQuadArchetypeShape(profile?.profileCode ?? "") ?? (mode === "create" ? "blank-legacy" : "custom");
  });
  const [classSize, setClassSize] = useState<DroneSizeClass>("large");
  const [profileSource, setProfileSource] = useState<DroneProfileSource>("custom");
  const [hasCustomEdits, setHasCustomEdits] = useState(false);
  const [pendingArchetypeId, setPendingArchetypeId] = useState<QuadArchetypeId | null>(null);
  const [pendingProfileSource, setPendingProfileSource] = useState<DroneProfileSource | null>(null);

  useEffect(() => {
    setDraft(profile);
    const nextGeometry = profile?.geometry ?? { ...DEFAULT_DRONE_GEOMETRY };
    setGeometry(nextGeometry);
    if (Object.keys(validateDroneGeometry(nextGeometry)).length === 0) setLastValidGeometry(nextGeometry);
    setFormError("");
    setIsSaving(false);
    setArchetypeId(
      resolveQuadArchetypeShape(profile?.profileCode ?? "") ?? (mode === "create" ? "blank-legacy" : "custom"),
    );
    setClassSize("large");
    setProfileSource("custom");
    setHasCustomEdits(false);
    setPendingArchetypeId(null);
    setPendingProfileSource(null);
  }, [profile]);

  const geometryErrors = useMemo(() => validateDroneGeometry(geometry), [geometry]);
  const geometryValid = Object.keys(geometryErrors).length === 0;
  const previewGeometry = geometryValid ? geometry : lastValidGeometry;
  const massKg = droneGeometryMass(previewGeometry);
  const payloadMassKg = getDronePayloads(previewGeometry).reduce((sum, payload) => sum + payload.massKg, 0);
  const thrustRatio = droneGeometryThrustRatio(previewGeometry);
  const archetypeShape = useMemo(() => resolveQuadArchetypeShape(draft?.profileCode ?? ""), [draft?.profileCode]);
  const previewShape = mode === "create" && archetypeId === "blank-legacy" ? "blank-legacy" : archetypeShape;

  if (!draft) return null;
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
    if (Object.keys(validateDroneGeometry(next)).length === 0) setLastValidGeometry(next);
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
      sensors: (draft.onboarding?.sensors ?? []).filter((sensor) => sensor.id !== id),
    });
  const patchSensor = (sensor: DroneSensorProfile) =>
    patchOnboarding({
      sensors: (draft.onboarding?.sensors ?? []).map((current) => (current.id === sensor.id ? sensor : current)),
    });
  const applyStartingProfile = (nextArchetypeId: QuadArchetypeId) => {
    const blank = newDroneProfile(draft.id, draft.workspaceId);
    const nextProfile =
      nextArchetypeId === "custom"
        ? blank
        : {
            ...applyQuadArchetype(blank, nextArchetypeId),
            onboarding: structuredClone(DEFAULT_DRONE_ONBOARDING_DATA),
          };
    nextProfile.appearanceMode = draft.appearanceMode ?? "generated-8-bit";
    nextProfile.appearanceGlbAssetId = draft.appearanceGlbAssetId;
    nextProfile.appearanceGlbRotationDegrees = draft.appearanceGlbRotationDegrees;
    nextProfile.appearanceGlbThumbnailDataUrl = draft.appearanceGlbThumbnailDataUrl;
    nextProfile.appearanceGlbFileName = draft.appearanceGlbFileName;
    const nextGeometry = nextProfile.geometry ?? { ...DEFAULT_DRONE_GEOMETRY };
    setDraft(nextProfile);
    setGeometry(nextGeometry);
    if (Object.keys(validateDroneGeometry(nextGeometry)).length === 0) setLastValidGeometry(nextGeometry);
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
    if (source === "catalog") return setProfileSource(source);
    if (source === "custom" && archetypeId === "blank-legacy") {
      setProfileSource(source);
      if (profileSource === "class" && !hasCustomEdits) applyStartingProfile("custom");
      return;
    }
    if (hasCustomEdits) {
      setPendingProfileSource(source);
      setPendingArchetypeId("blank-legacy");
      return;
    }
    setProfileSource(source);
    if (source === "class") applyClassSize("large");
    else applyStartingProfile("blank-legacy");
  };
  function applyClassSize(sizeClass: DroneSizeClass) {
    const classConfiguration = geometryForBlankClass(sizeClass, geometry);
    const { classSpec, geometry: nextGeometry } = classConfiguration;
    setClassSize(sizeClass);
    setArchetypeId("blank-legacy");
    setGeometry(nextGeometry);
    if (Object.keys(validateDroneGeometry(nextGeometry)).length === 0) setLastValidGeometry(nextGeometry);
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
  const submit = async () => {
    if (mode === "detail" || isSaving) return;
    if (
      draft.appearanceMode === "imported-glb" &&
      !draft.appearanceGlbThumbnailDataUrl &&
      !draft.appearanceGlbAssetId &&
      !appearanceGlb.pendingUploadBytes
    ) {
      setTab("appearance");
      setFormError("Choose a GLB model before saving this appearance.");
      return;
    }
    if (!draft.name.trim()) {
      setTab("geometry");
      setFormError("Enter a drone name before saving.");
      window.requestAnimationFrame(() => document.querySelector<HTMLInputElement>("#ms-drone-name")?.focus());
      return;
    }
    if (!geometryValid) {
      const hasPayloadErrors = Object.keys(geometryErrors).some((key) => key.startsWith("payload."));
      setTab(hasPayloadErrors ? "payloads" : "geometry");
      setFormError("Fix the highlighted geometry fields before saving.");
      window.requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }

    let nextAppearanceGlbAssetId = draft.appearanceGlbAssetId;
    if (draft.appearanceMode === "imported-glb" && appearanceGlb.pendingUploadBytes) {
      setIsSaving(true);
      setFormError("");
      try {
        nextAppearanceGlbAssetId = await appearanceGlb.persistPendingUpload(draft);
      } catch (cause) {
        setFormError(cause instanceof Error ? cause.message : "Could not save the GLB model in this browser.");
        setIsSaving(false);
        return;
      }
      setIsSaving(false);
    }

    onSave({
      ...draft,
      name: draft.name.trim(),
      profileCode: draft.profileCode?.trim() ?? "",
      ...(draft.appearanceMode === "imported-glb"
        ? {
            appearanceGlbAssetId: nextAppearanceGlbAssetId,
            appearanceGlbRotationDegrees: appearanceGlb.rotationDegrees,
          }
        : {}),
      geometry,
      onboarding: draft.onboarding ?? DEFAULT_DRONE_ONBOARDING_DATA,
    });
  };

  const pageTitle =
    mode === "create"
      ? "Add drone"
      : mode === "detail"
        ? (profile?.name ?? draft.name)
        : `Edit ${profile?.name ?? draft.name}`;

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        const nextTab = String(value);
        if (EDITOR_TABS.has(nextTab as EditorTab)) setTab(nextTab as EditorTab);
      }}
      className="flex h-full min-h-0 w-full max-w-none flex-1 flex-col gap-0 overflow-hidden"
    >
      <DroneProfileEditorLayout
        pageTitle={pageTitle}
        tab={tab}
        onTabChange={setTab}
        account={account}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((open) => !open)}
        inspectorWidth={inspectorWidth}
        onInspectorWidthChange={setInspectorWidth}
        formError={formError}
        onCancel={onCancel}
        onSave={() => void submit()}
        mode={mode}
        draft={draft}
        geometry={geometry}
        geometryErrors={geometryErrors}
        patchGeometry={patchGeometry}
        patchDraft={patchDraft}
        archetypeId={archetypeId}
        classSize={classSize}
        profileSource={profileSource}
        handleProfileSourceChange={handleProfileSourceChange}
        requestStartingProfile={requestStartingProfile}
        applyClassSize={applyClassSize}
        importProfile={importProfile}
        patchOnboarding={patchOnboarding}
        addSensor={addSensor}
        removeSensor={removeSensor}
        patchSensor={patchSensor}
        massKg={massKg}
        setFormError={setFormError}
        appearanceGlbSourceBytes={appearanceGlb.sourceBytes}
        appearanceGlbRotationDegrees={appearanceGlb.rotationDegrees}
        setAppearanceGlbSourceBytes={appearanceGlb.setSourceBytes}
        setAppearanceGlbRotationDegrees={appearanceGlb.setRotationDegrees}
        onAppearanceGlbImport={appearanceGlb.handleImport}
        onAppearanceGlbRotationChange={appearanceGlb.handleRotationChange}
        onAppearanceGlbThumbnailChange={appearanceGlb.handleThumbnailChange}
        setResetKey={setResetKey}
        hasCustomEdits={hasCustomEdits}
        previewShape={previewShape}
        previewGeometry={previewGeometry}
        geometryValid={geometryValid}
        payloadMassKg={payloadMassKg}
        thrustRatio={thrustRatio}
        view={view}
        setView={setView}
        resetKey={resetKey}
        onboardingRecordId={onboardingRecordId}
      />
      <DroneReplaceDraftDialog
        open={pendingArchetypeId !== null}
        onClose={() => {
          setPendingArchetypeId(null);
          setPendingProfileSource(null);
        }}
        onConfirm={() => {
          if (pendingProfileSource === "class") {
            setProfileSource("class");
            applyClassSize("large");
          } else if (pendingArchetypeId) {
            applyStartingProfile(pendingArchetypeId);
            if (pendingProfileSource) setProfileSource(pendingProfileSource);
          }
          if (pendingProfileSource === "custom") setProfileSource(pendingProfileSource);
          setPendingArchetypeId(null);
          setPendingProfileSource(null);
        }}
      />
    </Tabs>
  );
}
