import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  isValidRing,
  circleFootprint,
  placementInputKey,
  sameSurfaceIdentity,
  uid,
  type AvoidZone,
  type EnuPoint,
  type StudioMission,
  type SurfaceMeshIdentity,
  type SurfaceRay,
} from "@/domain/mission-model";
import { formatMeasurementText } from "@/shared/measurement-units";
import { readMissionDesignPreferences } from "@/shared/mission-design-preferences";
import type { useDrawingSession } from "./use-drawing-session";
import type { StudioCommandsModel } from "./use-mission-commands";
import type { StudioUiState } from "./use-studio-ui-state";
import {
  appendExclusionDraftAnchor,
  buildExclusionPlacementRecord,
  canCommitExclusionPlacement,
  createInitialExclusionDraft,
  resolveEffectiveExclusionDraftStatus,
  syncExclusionDraftSource,
  type ExclusionPlacementDraftState,
} from "./exclusion-placement-state";
import { createExclusionOffsetPickHandler, setOffsetExclusionDraftFloor } from "./exclusion-offset-pick";
import { exclusionDraftTakeoffGate, nonPlacedExclusionDraftTakeoffMessage } from "./exclusion-draft-takeoff";
import {
  applyExclusionPolygonSolveResult,
  exclusionDraftModeHandlers,
  syncInsertedExclusionDraftAnchor,
  syncRemovedExclusionDraftAnchor,
} from "./exclusion-draft-mode-handlers";
import { createNoLandingSurfacePickHandler } from "./no-landing-pick";
import { resolveAndCommitPlacedCylinder } from "./exclusion-cylinder-commit";
import { useExclusionPlacementResolver } from "./exclusion-surface-resolver";
import type { MissionWorldModelSource } from "@/features/scene/mission-scene-types";
export { useExclusionPlacementResolver, type ExclusionPlacementResolverHandle } from "./exclusion-surface-resolver";
export { resolveEffectiveExclusionDraftStatus, type ExclusionWorkerStatus } from "./exclusion-placement-state";
const WORLD_LOADING_MSG = "Loading World surface…";
const WORLD_UNAVAILABLE_MSG = "World surface unavailable; reload World before adding Exclusion zones.";
const identityKeyOf = (id: SurfaceMeshIdentity | null) =>
  id ? `${id.worldId}|${id.revisionId}|${id.assetId}|${id.transformKey}` : "";
export function useExclusionPlacementController({
  mission,
  sceneWorld,
  drawing,
  commands,
  ui,
}: {
  mission: StudioMission;
  sceneWorld: MissionWorldModelSource;
  drawing: ReturnType<typeof useDrawingSession>;
  commands: StudioCommandsModel;
  ui: StudioUiState;
}) {
  const resolver = useExclusionPlacementResolver({ mission, sceneWorld });
  const [draft, setDraft] = useState<ExclusionPlacementDraftState>(() =>
    createInitialExclusionDraft(resolver.worldIdentity),
  );
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const requestSeqRef = useRef(0),
    pickSessionRef = useRef(0),
    cylinderCommitSeqRef = useRef(0);
  const prevShapeRef = useRef(drawing.pendingShape);
  const active = ui.stage === "design" && ["avoid", "inclusion"].includes(drawing.tool) && resolver.is3dWorldMission;
  const idKey = identityKeyOf(resolver.worldIdentity);
  const liveRef = useRef({ active, tool: drawing.tool, shape: drawing.pendingShape, idKey });
  liveRef.current = { active, tool: drawing.tool, shape: drawing.pendingShape, idKey };
  useEffect(() => {
    pickSessionRef.current += 1;
    return () => void (pickSessionRef.current += 1);
  }, [drawing.pendingShape, drawing.tool, ui.stage, idKey]);
  useEffect(() => {
    if (prevShapeRef.current !== drawing.pendingShape && drawing.pending.length > 0) {
      prevShapeRef.current = drawing.pendingShape;
      requestSeqRef.current += 1;
      pickSessionRef.current += 1;
      drawing.setPending([]);
      drawing.setDraftCursor(null);
      drawing.setCloseDraftAtStart(false);
      setDraft((prev) => ({
        ...createInitialExclusionDraft(resolver.worldIdentity),
        mode: prev.mode,
        minimumGapM: prev.minimumGapM,
      }));
      return;
    }
    prevShapeRef.current = drawing.pendingShape;
    const inactive = (drawing.tool !== "avoid" && drawing.tool !== "inclusion") || drawing.pending.length === 0;
    if (inactive && (draft.anchors.length > 0 || draft.resolved || draft.diagnostic)) {
      requestSeqRef.current += 1;
      pickSessionRef.current += 1;
      setDraft(createInitialExclusionDraft(resolver.worldIdentity));
      return;
    }
    if (inactive) return;
    setDraft((prev) => {
      const next = syncExclusionDraftSource(prev, resolver.worldIdentity);
      return prev.source === next.source ||
        (prev.source && next.source && sameSurfaceIdentity(prev.source, next.source))
        ? prev
        : next;
    });
  }, [
    drawing.pending.length,
    drawing.pendingShape,
    drawing.setCloseDraftAtStart,
    drawing.setDraftCursor,
    drawing.setPending,
    drawing.tool,
    resolver.worldIdentity,
  ]);
  const draftPoints = useMemo(() => draft.anchors.map((a) => ({ x: a.position.x, y: a.position.y })), [draft.anchors]);
  const ringValid = draftPoints.length >= 3 && isValidRing(draftPoints);
  const heightM = drawing.draftAvoidSettings.heightM;
  const recipeKey = useMemo(
    () =>
      !draft.source || draft.anchors.length < 3 || !ringValid
        ? null
        : placementInputKey(
            { points: draftPoints, heightM },
            { mode: draft.mode, minimumGapM: draft.minimumGapM, source: draft.source, anchors: draft.anchors },
          ),
    [draft.anchors, draft.minimumGapM, draft.mode, draft.source, draftPoints, heightM, ringValid],
  );
  useEffect(() => {
    if (
      !active ||
      drawing.pendingShape !== "polygon" ||
      !resolver.isWorldActive ||
      resolver.workerStatus !== "ready" ||
      !recipeKey ||
      !draft.source
    )
      return;
    if (draft.status === "stale" || (draft.resolved?.key === recipeKey && draft.status === "ready")) return;
    const requestSeq = ++requestSeqRef.current;
    const requestKey = `${recipeKey}#${requestSeq}`;
    const expectedSource = draft.source;
    let cancelled = false;
    setDraft((prev) => ({ ...prev, status: "resolving", resolved: null, diagnostic: null }));
    void resolver
      .resolvePlacement({
        mode: draft.mode,
        minimumGapM: draft.minimumGapM,
        heightM,
        anchors: draft.anchors,
        requestKey,
      })
      .then((res) => {
        applyExclusionPolygonSolveResult({
          cancelled,
          requestSeq,
          currentRequestSeq: () => requestSeqRef.current,
          requestKey,
          recipeKey,
          expectedSource,
          res,
          setDraft,
        });
      });
    return () => void (cancelled = true);
  }, [
    active,
    drawing.pendingShape,
    draft.anchors,
    draft.minimumGapM,
    draft.mode,
    draft.source,
    heightM,
    recipeKey,
    resolver,
  ]);
  useEffect(() => {
    if (!active || draft.mode !== "offset" || !Number.isFinite(drawing.drawingAltM)) return;
    const z = drawing.drawingAltM;
    setDraft((prev) => setOffsetExclusionDraftFloor(prev, z));
    drawing.setPending((prev) => prev.map((point) => ({ ...point, z })));
  }, [active, draft.mode, drawing.drawingAltM, drawing.setPending]);
  const onPickExclusionSurface = useCallback(
    async (ray: SurfaceRay) => {
      if (!active) return;
      const failPick = (status: ExclusionPlacementDraftState["status"], code: string, message: string) => {
        setDraft((prev) => ({ ...prev, status, diagnostic: { code, message } }));
        ui.say(message);
      };
      if (!resolver.isWorldActive || resolver.workerStatus !== "ready" || !resolver.worldIdentity) {
        const loading = resolver.workerStatus === "loading";
        return failPick(
          loading ? "loading" : "error",
          "NOT_READY",
          loading
            ? "Loading World surface…"
            : (resolver.workerError ?? "World surface unavailable; reload World before adding Exclusion zones."),
        );
      }
      const expectedSession = pickSessionRef.current;
      const expected = { ...liveRef.current };
      const result = await resolver.queryRay(ray);
      const now = liveRef.current;
      if (
        !now.active ||
        pickSessionRef.current !== expectedSession ||
        now.idKey !== expected.idKey ||
        now.tool !== expected.tool ||
        now.shape !== expected.shape
      ) {
        return;
      }
      if (!result.ok)
        return failPick(
          "error",
          result.error,
          "Could not pick a point on the 3D World surface. Try again after the model finishes loading.",
        );
      if (!result.hit)
        return failPick(
          draftRef.current.status,
          "INVALID_SEED",
          `Click directly on a 3D World surface to place an ${drawing.tool === "inclusion" ? "Inclusion" : "Exclusion"} boundary point.`,
        );
      const appended = appendExclusionDraftAnchor(draftRef.current, result.hit, resolver.worldIdentity);
      draftRef.current = appended.state;
      setDraft(appended.state);
      if (!appended.ok) return void (appended.state.diagnostic?.message && ui.say(appended.state.diagnostic.message));
      const { x, y, z } = result.hit.position;
      drawing.setPending((prev) => [...prev, { x, y, z }]);
    },
    [active, drawing, resolver, ui],
  );
  const onPickExclusionOffsetPoint = createExclusionOffsetPickHandler(
    active,
    resolver.worldIdentity,
    draftRef,
    setDraft,
    drawing,
    ui.say,
  );
  const pendingRemovalStateRef = useRef({ requestSeqRef, pickSessionRef, draftRef, setDraft });
  const onRemoveExclusionPendingPoint = (index: number) => {
    if (active) syncRemovedExclusionDraftAnchor(index, resolver.worldIdentity, pendingRemovalStateRef.current);
    drawing.onRemovePendingPoint(index);
  };
  const onInsertExclusionPendingPoint = useCallback(
    (index: number, point: { x: number; y: number; z: number }) => {
      if (!active) return drawing.onInsertPendingPoint(index, point);
      syncInsertedExclusionDraftAnchor({
        index,
        point,
        identity: resolver.worldIdentity,
        drawingAltM: drawing.drawingAltM,
        queryRay: resolver.queryRay,
        drawing,
        state: pendingRemovalStateRef.current,
      });
    },
    [active, drawing, resolver.queryRay, resolver.worldIdentity],
  );
  const onPickNoLandingSurface = createNoLandingSurfacePickHandler({
    isReady: () => resolver.is3dWorldMission && resolver.isWorldActive && resolver.workerStatus === "ready",
    sessionRef: pickSessionRef,
    identityKey: () => identityKeyOf(resolver.worldIdentity),
    currentIdentityKey: () => identityKeyOf(resolver.worldIdentity),
    currentTool: () => drawing.tool,
    queryRay: resolver.queryRay,
    setPending: drawing.setPending,
    onUnavailable: () =>
      ui.say(resolver.workerStatus === "loading" ? WORLD_LOADING_MSG : (resolver.workerError ?? WORLD_UNAVAILABLE_MSG)),
    onMiss: () => ui.say("Click directly on a 3D World surface to place a No landing boundary point."),
  });
  const { onModeChange, onMinimumGapChange } = exclusionDraftModeHandlers(draftRef, setDraft, drawing);
  const baseGate = canCommitExclusionPlacement(draft, ringValid, active);
  const eff = resolveEffectiveExclusionDraftStatus({
    is3dWorldMission: active,
    isWorldActive: resolver.isWorldActive,
    workerStatus: resolver.workerStatus,
    workerError: resolver.workerError,
    draftStatus: draft.status,
    draftDiagnostic: draft.diagnostic,
    commitReason: baseGate.reason,
    commitOk: baseGate.ok,
  });
  const takeoff =
    drawing.tool === "avoid"
      ? exclusionDraftTakeoffGate(
          mission,
          draftPoints,
          heightM,
          draft,
          drawing.draftAvoidSettings.clearanceM,
          eff.status,
          eff.canCommit,
          eff.statusMessage,
        )
      : {
          status: eff.status,
          statusMessage: eff.statusMessage,
          commitGate: { ok: eff.canCommit, reason: eff.statusMessage },
        };
  const commitGate = takeoff.commitGate;
  const cylinderCenter = drawing.pending[0];
  const cylinderRadius =
    cylinderCenter && drawing.draftCursor
      ? Math.hypot(drawing.draftCursor.x - cylinderCenter.x, drawing.draftCursor.y - cylinderCenter.y)
      : 0;
  const cylinderRing = cylinderCenter && cylinderRadius >= 0.5 ? circleFootprint(cylinderCenter, cylinderRadius) : [];
  const cylinderTakeoffMessage =
    active && drawing.pendingShape === "cylinder" && drawing.tool === "avoid"
      ? nonPlacedExclusionDraftTakeoffMessage(mission, {
          points: drawing.pending,
          shape: "cylinder",
          cursor: drawing.draftCursor,
          heightM,
          clearanceM: drawing.draftAvoidSettings.clearanceM,
          baseAltM: typeof cylinderCenter?.z === "number" ? cylinderCenter.z : drawing.drawingAltM,
        })
      : null;
  const effectiveCommitGate =
    active && drawing.pendingShape === "cylinder"
      ? {
          ok:
            resolver.isWorldActive &&
            resolver.workerStatus === "ready" &&
            !["loading", "resolving", "stale", "error", "collision"].includes(draft.status) &&
            Boolean(cylinderCenter && cylinderRadius >= 0.5 && isValidRing(cylinderRing)) &&
            !cylinderTakeoffMessage,
          reason: cylinderTakeoffMessage ?? takeoff.statusMessage,
        }
      : commitGate;
  const commitPlacedCylinder = useCallback(
    async (center: EnuPoint, radiusM: number) => {
      if (!active || drawing.pendingShape !== "cylinder") return;
      const ring = circleFootprint(center, radiusM);
      if (radiusM < 0.5 || ring.length < 3 || !isValidRing(ring)) return;
      if (!resolver.isWorldActive || resolver.workerStatus !== "ready" || !resolver.worldIdentity) {
        ui.say(
          resolver.workerStatus === "loading" ? WORLD_LOADING_MSG : (resolver.workerError ?? WORLD_UNAVAILABLE_MSG),
        );
        return;
      }
      const requestKey = `cylinder#${++requestSeqRef.current}#${++cylinderCommitSeqRef.current}`;
      const commitSeq = cylinderCommitSeqRef.current;
      const expectedSession = pickSessionRef.current;
      await resolveAndCommitPlacedCylinder({
        center,
        radiusM,
        active,
        isCylinder: drawing.pendingShape === "cylinder",
        drawingAltM: drawing.drawingAltM,
        heightM,
        mission,
        tool: drawing.tool,
        draftAvoidSettings: drawing.draftAvoidSettings,
        draftRef,
        setDraft,
        resolver,
        requestKey,
        expectedSession,
        currentSession: () => pickSessionRef.current,
        commitSeq,
        currentCommitSeq: () => cylinderCommitSeqRef.current,
        onCommitSequence: () => {
          requestSeqRef.current += 1;
          cylinderCommitSeqRef.current += 1;
          pickSessionRef.current += 1;
        },
        updateMission: commands.updateMissionFromPanel,
        setSelection: ui.setSelection,
        clearPending: () => drawing.setPending([]),
        clearDraftCursor: () => drawing.setDraftCursor(null),
        clearDraftClosure: () => drawing.setCloseDraftAtStart(false),
        setTool: drawing.setTool,
        say: ui.say,
      });
    },
    [active, commands, drawing, heightM, mission, resolver, ui],
  );
  const commitExclusionDraft = useCallback(() => {
    if (drawing.pendingShape === "cylinder") {
      if (cylinderCenter) void commitPlacedCylinder(cylinderCenter, cylinderRadius);
      return;
    }
    if (!active) return commands.closePendingShape();
    if (!commitGate.ok) return void (commitGate.reason && ui.say(commitGate.reason));
    const built = buildExclusionPlacementRecord(draftPoints, heightM, draft);
    if (!built.ok || !built.placement.resolved) {
      return ui.say(built.ok ? "Exclusion volume must resolve before adding." : built.diagnostic.message);
    }
    const zone: AvoidZone = {
      id: uid("avoid"),
      label: `${drawing.tool === "inclusion" ? "Inclusion" : "Exclusion"} zone ${mission.avoids.length + 1}`,
      zoneKind: drawing.tool === "inclusion" ? "inclusion" : "exclusion",
      shape: "polygon",
      points: draftPoints,
      ...drawing.draftAvoidSettings,
      baseAltM: built.placement.resolved.bottomZ,
      placement: built.placement,
    };
    const modeText = zone.placement?.mode === "offset" ? "Set base altitude" : "Attach to surface";
    const msg = formatMeasurementText(`${zone.label} added (${modeText}).`, readMissionDesignPreferences().unitSystem);
    commands.updateMissionFromPanel({ ...mission, avoids: [...mission.avoids, zone] }, msg);
    ui.setSelection({ kind: "avoid", id: zone.id });
    requestSeqRef.current += 1;
    pickSessionRef.current += 1;
    setDraft(createInitialExclusionDraft(resolver.worldIdentity));
    drawing.setPending([]);
    drawing.setDraftCursor(null);
    drawing.setCloseDraftAtStart(false);
    drawing.setTool("select");
  }, [
    active,
    commands,
    commitGate,
    commitPlacedCylinder,
    cylinderCenter,
    cylinderRadius,
    draft,
    draftPoints,
    drawing,
    heightM,
    mission,
    resolver.worldIdentity,
    ui,
  ]);
  return {
    resolver,
    activeExclusionDraft: active,
    draft,
    effectiveStatus: takeoff.status,
    effectiveStatusMessage: takeoff.statusMessage,
    commitGate: effectiveCommitGate,
    draftPreview: null,
    onPickExclusionSurface: active && draft.mode === "surface" ? onPickExclusionSurface : undefined,
    onPickExclusionOffsetPoint: active && draft.mode === "offset" ? onPickExclusionOffsetPoint : undefined,
    onRemoveExclusionPendingPoint,
    onInsertExclusionPendingPoint,
    onPickNoLandingSurface: resolver.is3dWorldMission ? onPickNoLandingSurface : undefined,
    onModeChange,
    onMinimumGapChange,
    commitExclusionDraft,
    commitPlacedCylinder,
  };
}
