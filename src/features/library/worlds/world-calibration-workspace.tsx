import { useEffect, useMemo, useState } from "react";
import {
  applyWorldEditorEdit,
  computeScaleFromTwoPoints,
  createWorldEditorHistory,
  redoWorldEditorEdit,
  undoWorldEditorEdit,
  type WorldGroundCandidate,
  type WorldRevisionParams,
  type WorldVec3,
} from "@/domain/world-management";
import { inspectWorldGlbBuffer } from "@/features/library/database/world-glb-inspector";
import { loadWorldGlbModel } from "@/features/library/database/world-glb-asset-access";
import { appendWorldRevision, resolveWorldDetails } from "@/features/library/database/world-management-store";
import type {
  WorldCalibrationStep,
  WorldTransformMode,
  WorldCalibrationWorkspaceProps,
} from "./world-calibration-inspector-types";
import { initialWorldCalibrationParams } from "./world-calibration-workspace-utils";
import {
  copyWorldCalibrationPath,
  exportWorldCalibrationModel,
  exportWorldCalibrationSdf,
  openWorldCalibrationFolder,
} from "./world-calibration-workspace-exports";
import { libraryToastManager } from "@/features/library/library-toast-manager";
import { WorldCalibrationWorkbench } from "./world-calibration-workbench";
import { WorldCalibrationWorkspaceDialogs } from "./world-calibration-workspace-dialogs";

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
}: WorldCalibrationWorkspaceProps) {
  const world = resolveWorldDetails(input);
  const initial = useMemo(() => initialWorldCalibrationParams(world, revision), [input, revision]);
  const [history, setHistory] = useState(() => createWorldEditorHistory(initial));
  const [step, setStep] = useState<WorldCalibrationStep>(initialStep);
  const [scalePoints, setScalePoints] = useState<WorldVec3[]>(initial.scalePointsM ?? []);
  const [scalePointTarget, setScalePointTarget] = useState<0 | 1>(0);
  const [manualScaleFactor, setManualScaleFactor] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState("");
  const [candidates, setCandidates] = useState<WorldGroundCandidate[]>([]);
  const [layer, setLayer] = useState<"visual" | "collision">("visual");
  const [appliedBasemapGeo, setAppliedBasemapGeo] = useState<{ lat: number; lon: number } | null>(null);
  const [transformMode, setTransformMode] = useState<WorldTransformMode>("translate");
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
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        setSaved(false);
        setHistory((current) => (event.shiftKey ? redoWorldEditorEdit(current) : undoWorldEditorEdit(current)));
        return;
      }
      if (step !== "ground" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() === "w") setTransformMode("translate");
      if (event.key.toLowerCase() === "e") setTransformMode("rotate");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [step]);

  const change = (next: WorldRevisionParams) => {
    setSaved(false);
    setSaveError("");
    setHistory((current) => applyWorldEditorEdit(current, next));
  };

  const moveTo = (destination: Destination) => {
    setPendingDestination(null);
    if (destination === "library") onBackToLibrary();
    else setStep(destination);
  };

  const requestMove = (destination: Destination) => {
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
    const target = pendingDestination;
    setHistory(createWorldEditorHistory(initial));
    setScalePoints(initial.scalePointsM ?? []);
    setManualScaleFactor(false);
    setSaved(false);
    setDirtyDialogOpen(false);
    setSaveError("");
    if (target) moveTo(target);
  };

  const detectGround = async () => {
    setDetecting(true);
    setDetectError("");
    let found: WorldGroundCandidate[] = [];
    try {
      const blob = world.glbAssetId ? await loadWorldGlbModel(world.glbAssetId) : null;
      if (blob) found = (await inspectWorldGlbBuffer(await blob.arrayBuffer(), blob.size)).groundCandidates;
    } catch {
      setDetectError("Ground detection used World bounds because the GLB could not be inspected.");
    } finally {
      setDetecting(false);
    }
    if (!found.length) {
      const bbox = world.metrics?.bboxM ?? params.bboxM;
      found = [
        {
          id: "ground-bounds-bottom",
          label: "Bounding box floor",
          pointCount: world.metrics?.triangles ?? 0,
          quality: "partial",
          normalYUp: { x: 0, y: 1, z: 0 },
          offsetZ: -bbox.z / 2,
        },
        {
          id: "ground-central-plane",
          label: "Central horizontal plane",
          pointCount: Math.max(1, Math.floor((world.metrics?.triangles ?? 0) * 0.18)),
          quality: "ambiguous",
          normalYUp: { x: 0, y: 1, z: 0 },
          offsetZ: 0,
        },
      ];
    }
    setCandidates(found);
    if (found[0]) selectCandidate(found[0]);
  };

  const selectCandidate = (candidate: WorldGroundCandidate) => {
    const tilt = Math.atan2(-candidate.normalYUp.z, candidate.normalYUp.y) * (180 / Math.PI);
    change({
      ...params,
      groundOffsetZ: -candidate.offsetZ * params.scale,
      groundTiltDeg: tilt,
      selectedCandidateId: candidate.id,
    });
  };

  const pickScalePoint = (index: 0 | 1) => {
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
    const next: WorldRevisionParams = { ...params, scaleRealDistanceM: value };
    setManualScaleFactor(false);
    const [pointA, pointB] = scalePoints;
    if (pointA && pointB) next.scale = computeScaleFromTwoPoints(pointA, pointB, value).factor;
    change(next);
  };

  const changeScaleFactor = (value: number) => {
    if (!Number.isFinite(value) || value <= 0) return;
    setManualScaleFactor(true);
    change({ ...params, scale: value });
  };

  const copyPath = () => copyWorldCalibrationPath(world);
  const openFolder = () => openWorldCalibrationFolder(world);
  const exportModel = () => exportWorldCalibrationModel(world, setSaving);
  const exportSdf = () => exportWorldCalibrationSdf(world, revision);

  const renameWorld = (nextName: string) => {
    const updated = persist({ ...world, name: nextName, updatedAt: new Date().toISOString() });
    if (updated) {
      setRenameOpen(false);
      libraryToastManager.add({ title: `Renamed World to ${nextName}.` });
    } else {
      libraryToastManager.add({ title: "World name could not be saved." });
    }
  };

  const confirmDeleteWorld = () => {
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
    step,
    params,
    baseline: initial,
    history,
    dirty,
    saved,
    saving,
    saveError,
    candidates,
    detecting,
    detectError,
    scalePoints,
    scalePointTarget,
    realDistance,
    manualScaleFactor,
    transformMode,
    inspectorOpen,
    inspectorWidth,
    layer,
    appliedBasemapGeo,
    badSpawn,
    onInspectorWidthChange: setInspectorWidth,
    onToggleInspector: () => setInspectorOpen((open) => !open),
    onStep: requestMove,
    onBackToLibrary: () => requestMove("library"),
    onEditName: () => setRenameOpen(true),
    onDeleteWorld: () => setDeleteOpen(true),
    onOpenRevision,
    onExportModel: () => void exportModel(),
    onExportSdf: exportSdf,
    onSync: () => setSyncOpen(true),
    onUndo: () => {
      setSaved(false);
      setHistory(undoWorldEditorEdit(history));
    },
    onRedo: () => {
      setSaved(false);
      setHistory(redoWorldEditorEdit(history));
    },
    onChange: change,
    onDetect: () => void detectGround(),
    onSelectCandidate: selectCandidate,
    onPickScalePoint: pickScalePoint,
    onRealDistanceChange: changeRealDistance,
    onManualScaleFactorChange: changeScaleFactor,
    onTransformModeChange: setTransformMode,
    onCopyPath: copyPath,
    onOpenFolder: openFolder,
    onOpenMission,
    onOpenProject,
    onSave: () => requestSave(null),
    onShortcuts: () => setShortcutsOpen(true),
    onResetScale: () => setManualScaleFactor(false),
    onGroundTransform: (transform: Partial<WorldRevisionParams>) => change({ ...params, ...transform }),
    onSpawn: (point: WorldVec3, hit: boolean) =>
      change({ ...params, spawnM: point, spawnHasCollision: badSpawn ? false : hit }),
    onPickPoint: handleScalePoint,
    onLayerChange: setLayer,
    onApplyBasemap: setAppliedBasemapGeo,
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
