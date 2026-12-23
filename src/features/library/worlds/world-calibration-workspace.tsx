import { useEffect, useMemo, useState } from "react";
import {
  applyWorldEditorEdit,
  computeScaleFromTwoPoints,
  createWorldEditorHistory,
  redoWorldEditorEdit,
  undoWorldEditorEdit,
  type WorldRevisionParams,
  type WorldVec3,
} from "@/domain/world-management";
import { appendWorldRevision, resolveWorldDetails } from "@/features/library/database/world-management-store";
import type { WorldCalibrationStep, WorldCalibrationWorkspaceProps } from "./world-calibration-inspector-types";
import { initialWorldCalibrationParams } from "./world-calibration-workspace-utils";
import {
  copyWorldCalibrationPath,
  exportWorldCalibrationModel,
  exportWorldCalibrationSdf,
  openWorldCalibrationFolder,
} from "./world-calibration-workspace-exports";
import { libraryToastManager } from "@/features/library/library-toast-manager";
import type { MissionBasemapStyle } from "@/shared/map-tiles";
import { WorldCalibrationWorkbench } from "./world-calibration-workbench";
import { useWorldGroundAlign } from "./use-world-ground-align";
import { WorldCalibrationWorkspaceDialogs } from "./world-calibration-workspace-dialogs";
import {
  cancelWorldReconstruction,
  isWorldReconstructionLocked,
  retryWorldReconstruction,
} from "./world-reconstruction-simulation";

type Destination = WorldCalibrationStep | "library";
export type { WorldMissionUse } from "./world-calibration-inspector-types";

export function WorldCalibrationWorkspace({
  world: input,
  worlds,
  missions,
  account,
  persist,
  onDeleteWorld,
  onOpenMission,
  onOpenProject,
  onBackToLibrary,
  onOpenRevision,
  onSaved,
  initialStep = "overview",
  revision,
  badSpawn = false,
  readOnly = false,
}: WorldCalibrationWorkspaceProps) {
  const world = resolveWorldDetails(input);
  const reconstructionLocked = isWorldReconstructionLocked(world);
  const initial = useMemo(() => initialWorldCalibrationParams(world, revision), [input, revision]);
  const [history, setHistory] = useState(() => createWorldEditorHistory(initial));
  const [step, setStep] = useState<WorldCalibrationStep>(initialStep);
  const activeStep: WorldCalibrationStep = reconstructionLocked ? "overview" : step;
  const [scalePoints, setScalePoints] = useState<WorldVec3[]>(initial.scalePointsM ?? []);
  const [scalePointTarget, setScalePointTarget] = useState<0 | 1>(0);
  const [manualScaleFactor, setManualScaleFactor] = useState(false);
  const [layer, setLayer] = useState<"visual" | "collision">("visual");
  const [appliedBasemapGeo, setAppliedBasemapGeo] = useState<{ lat: number; lon: number } | null>(null);
  const [basemapStyle, setBasemapStyle] = useState<MissionBasemapStyle>("openstreetmap");
  const [syncOpen, setSyncOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const [dirtyDialogOpen, setDirtyDialogOpen] = useState(false);
  const [collisionDialogOpen, setCollisionDialogOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorWidth, setInspectorWidth] = useState(400);
  const [pendingDestination, setPendingDestination] = useState<Destination | null>(null);
  const params = history.present;
  const dirty = JSON.stringify(params) !== JSON.stringify(initial);
  const realDistance = params.scaleRealDistanceM ?? 15.2;

  useEffect(() => {
    setHistory(createWorldEditorHistory(initial));
    setScalePoints(initial.scalePointsM ?? []);
  }, [initial]);

  useEffect(() => {
    setScalePoints(params.scalePointsM ?? []);
  }, [params.scalePointsM]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input,textarea,select,[contenteditable=true]")) return;
      if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key === "\\") {
        event.preventDefault();
        setInspectorOpen((open) => !open);
        return;
      }
      if (readOnly) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        setSaved(false);
        setHistory((current) => (event.shiftKey ? redoWorldEditorEdit(current) : undoWorldEditorEdit(current)));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [readOnly]);

  const change = (next: WorldRevisionParams) => {
    if (readOnly) return;
    setSaved(false);
    setSaveError("");
    setHistory((current) => applyWorldEditorEdit(current, next));
  };

  const groundAlignHook = useWorldGroundAlign({
    params,
    step: activeStep,
    worldId: world.id,
    glbAssetId: world.glbAssetId,
    readOnly,
    onCommitParams: change,
  });

  const moveTo = (destination: Destination) => {
    setPendingDestination(null);
    if (destination === "library") onBackToLibrary();
    else setStep(destination);
  };

  const requestMove = (destination: Destination) => {
    if (reconstructionLocked && destination !== "library" && destination !== "overview") return;
    if (readOnly) {
      moveTo(destination);
      return;
    }
    if (destination === step) return;
    if (destination === "library" && !dirty) {
      moveTo(destination);
      return;
    }
    if (dirty) {
      setPendingDestination(destination);
      setDirtyDialogOpen(true);
      return;
    }
    moveTo(destination);
  };

  const commit = (destination: Destination | null = null) => {
    if (readOnly) return;
    setSaving(true);
    const next = appendWorldRevision(world, params, "World calibration updated", world.ownerName ?? "You");
    const persisted = persist(next);
    setSaving(false);
    if (!persisted) {
      setSaveError("World revision could not be saved.");
      return;
    }
    setHistory(createWorldEditorHistory(params));
    setSaved(true);
    setDirtyDialogOpen(false);
    setCollisionDialogOpen(false);
    setSaveError("");
    onSaved?.();
    if (destination) moveTo(destination);
  };

  const requestSave = (destination: Destination | null = null) => {
    if (readOnly) return;
    if (!dirty) {
      if (destination) moveTo(destination);
      return;
    }
    setPendingDestination(destination);
    setDirtyDialogOpen(false);
    if (!params.spawnHasCollision || badSpawn) setCollisionDialogOpen(true);
    else commit(destination);
  };

  const discardAndMove = () => {
    if (readOnly) return;
    const target = pendingDestination;
    setHistory(createWorldEditorHistory(initial));
    setScalePoints(initial.scalePointsM ?? []);
    setManualScaleFactor(false);
    setSaved(false);
    setDirtyDialogOpen(false);
    setSaveError("");
    if (target) moveTo(target);
  };

  const pickScalePoint = (index: 0 | 1) => {
    if (readOnly) return;
    setManualScaleFactor(false);
    if (index === 1 && !scalePoints[0]) {
      setScalePointTarget(0);
      setScalePoints([]);
      change({ ...params, scalePointsM: [] });
      return;
    }
    setScalePointTarget(index);
    const next = index === 0 ? [] : scalePoints.slice(0, 1);
    setScalePoints(next);
    change({ ...params, scalePointsM: next });
  };

  const handleScalePoint = (point: WorldVec3) => {
    if (readOnly) return;
    const next = scalePointTarget === 0 || !scalePoints[0] ? [point] : [scalePoints[0], point];
    setScalePoints(next);
    const updated: WorldRevisionParams = { ...params, scalePointsM: next };
    const [pointA, pointB] = next;
    if (pointA && pointB && !manualScaleFactor)
      updated.scale = computeScaleFromTwoPoints(pointA, pointB, realDistance).factor;
    change(updated);
    if (scalePointTarget === 0) setScalePointTarget(1);
  };

  const changeRealDistance = (value: number) => {
    if (readOnly) return;
    const next: WorldRevisionParams = { ...params, scaleRealDistanceM: value };
    setManualScaleFactor(false);
    const [pointA, pointB] = scalePoints;
    if (pointA && pointB) next.scale = computeScaleFromTwoPoints(pointA, pointB, value).factor;
    change(next);
  };

  const changeScaleFactor = (value: number) => {
    if (readOnly) return;
    if (!Number.isFinite(value) || value <= 0) return;
    setManualScaleFactor(true);
    change({ ...params, scale: value });
  };

  const copyPath = () => copyWorldCalibrationPath(world);
  const openFolder = () => openWorldCalibrationFolder(world);
  const exportModel = () => {
    void exportWorldCalibrationModel(world, setSaving);
  };
  const exportSdf = () => exportWorldCalibrationSdf(world, revision);

  const renameWorld = (nextName: string) => {
    if (readOnly) return;
    const updated = persist({ ...world, name: nextName, updatedAt: new Date().toISOString() });
    if (updated) {
      setRenameOpen(false);
      libraryToastManager.add({ title: `Renamed World to ${nextName}.` });
    } else {
      libraryToastManager.add({ title: "World name could not be saved." });
    }
  };

  const confirmDeleteWorld = () => {
    if (readOnly) return;
    setDeleteOpen(false);
    const deleted = onDeleteWorld?.(world.id);
    if (deleted !== false) {
      libraryToastManager.add({ title: `${world.name} deleted.` });
      onBackToLibrary();
    }
  };

  const workbenchProps = {
    world,
    missions,
    account,
    step: activeStep,
    readOnly,
    params,
    viewportParams: params,
    inspectorGroundProps: groundAlignHook.inspectorGroundProps,
    viewportGroundProps: groundAlignHook.viewportGroundProps,
    baseline: initial,
    history,
    dirty,
    saved,
    saving,
    saveError,
    scalePoints,
    scalePointTarget,
    realDistance,
    manualScaleFactor,
    inspectorOpen,
    inspectorWidth,
    layer,
    appliedBasemapGeo,
    basemapStyle,
    badSpawn,
    onInspectorWidthChange: setInspectorWidth,
    onToggleInspector: () => setInspectorOpen((open) => !open),
    onStep: requestMove,
    onBackToLibrary: () => requestMove("library"),
    onEditName: () => {
      if (!readOnly) setRenameOpen(true);
    },
    onDeleteWorld: () => {
      if (!readOnly) setDeleteOpen(true);
    },
    onOpenRevision,
    onExportModel: () => void exportModel(),
    onExportSdf: exportSdf,
    onSync: () => {
      if (!readOnly) setSyncOpen(true);
    },
    onUndo: () => {
      if (readOnly) return;
      setSaved(false);
      setHistory(undoWorldEditorEdit(history));
    },
    onRedo: () => {
      if (readOnly) return;
      setSaved(false);
      setHistory(redoWorldEditorEdit(history));
    },
    onChange: change,
    onPickScalePoint: pickScalePoint,
    onRealDistanceChange: changeRealDistance,
    onManualScaleFactorChange: changeScaleFactor,
    onCopyPath: copyPath,
    onOpenFolder: openFolder,
    onOpenMission,
    onOpenProject,
    onSave: () => requestSave(null),
    onShortcuts: () => setShortcutsOpen(true),
    onResetScale: () => {
      if (!readOnly) setManualScaleFactor(false);
    },
    onGroundTransform: (transform: Partial<WorldRevisionParams>) => change({ ...params, ...transform }),
    onSpawn: (point: WorldVec3, hit: boolean) =>
      change({ ...params, spawnM: point, spawnHasCollision: badSpawn ? false : hit }),
    onPickPoint: handleScalePoint,
    onLayerChange: setLayer,
    onApplyBasemap: (geo: { lat: number; lon: number } | null) => {
      if (!readOnly) setAppliedBasemapGeo(geo);
    },
    onBasemapStyleChange: (style: MissionBasemapStyle) => {
      if (!readOnly) setBasemapStyle(style);
    },
    onRetryReconstruction: () => {
      if (!readOnly) persist(retryWorldReconstruction(world));
    },
    onCancelReconstruction: () => {
      if (!readOnly) persist(cancelWorldReconstruction(world));
    },
  };
  const dialogProps = {
    dirtyOpen: dirtyDialogOpen,
    setDirtyOpen: setDirtyDialogOpen,
    collisionOpen: collisionDialogOpen,
    setCollisionOpen: setCollisionDialogOpen,
    shortcutsOpen,
    setShortcutsOpen,
    renameOpen,
    setRenameOpen,
    deleteOpen,
    setDeleteOpen,
    syncOpen,
    world,
    worlds,
    missions,
    persist,
    onCloseSync: () => setSyncOpen(false),
    onCancel: () => {
      setDirtyDialogOpen(false);
      setPendingDestination(null);
    },
    onDiscard: discardAndMove,
    onSave: () => requestSave(pendingDestination),
    onReviewSpawn: () => {
      setCollisionDialogOpen(false);
      setDirtyDialogOpen(false);
      setPendingDestination(null);
      setStep("spawn");
    },
    onSaveAnyway: () => commit(pendingDestination),
    onRenameWorld: renameWorld,
    onConfirmDeleteWorld: confirmDeleteWorld,
  };
  return (
    <>
      <WorldCalibrationWorkbench {...workbenchProps} />
      <WorldCalibrationWorkspaceDialogs {...dialogProps} />{" "}
    </>
  );
}
