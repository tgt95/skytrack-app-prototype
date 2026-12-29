import { useEffect, useRef, useState } from "react";
import type { StudioMission } from "@/domain/mission-model";
import { avoidConflictsWithTakeoff } from "@/domain/exclusion-takeoff";
import {
  resolveMoveReferenceAltitude,
  resolveMoveTargetLabel,
  translateMissionTargetXY,
  isMoveZoneTargetKind,
  type MissionMoveTarget,
} from "@/domain/mission-move";
import type { ActiveTargetMoveBridge } from "@/features/design/target-move-bridge";
import type { ExclusionPlacementResolverHandle } from "@/features/studio/use-exclusion-placement-resolver";
import { resolveEditedAvoidRequest } from "@/features/design/exclusion-edit-ruler";
type ResolveMoveResult = { mission: StudioMission; ok: true } | { mission: StudioMission; ok: false; error: string };
type Inputs = {
  mission: StudioMission;
  worldType: "2D" | "3D";
  onPreviewMission: (next: StudioMission, options?: { skipRoutingRefresh?: boolean }) => void;
  onCommitPreview: (next: StudioMission, label?: string) => void;
  onCancelPreview: () => void;
  onDetailEditStateChange: (active: boolean) => void;
  exclusionResolver?: ExclusionPlacementResolverHandle;
  onTargetMoveBridgeChange?: (bridge: ActiveTargetMoveBridge | null) => void;
};
export default function useTargetMoveActions(input: Inputs) {
  const [movingTarget, setMovingTarget] = useState<MissionMoveTarget | null>(null);
  const [moveOffset, setMoveOffsetState] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [moveError, setMoveError] = useState<string | null>(null);
  const baseMissionRef = useRef(input.mission);
  const dragStartOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const resolveSeqRef = useRef(0);
  const offsetFrameRef = useRef<number | null>(null);
  const pendingOffsetRef = useRef<{ x: number; y: number } | null>(null);
  const currentRef = useRef({ ...input, movingTarget, moveOffset });
  currentRef.current = { ...input, movingTarget, moveOffset };

  const applyMoveOffset = (nextOffset: { x: number; y: number }) => {
    const { movingTarget: target, mission, onPreviewMission } = currentRef.current;
    if (!target) return mission;
    resolveSeqRef.current++;
    const base = baseMissionRef.current;
    const zone = isMoveZoneTargetKind(target.kind) ? base.avoids.find((item) => item.id === target.id) : null;
    const isPlacedZone = Boolean(zone?.placement);
    const skipRoutingRefresh = Boolean(isPlacedZone && draggingRef.current);
    const next = translateMissionTargetXY(base, target, nextOffset.x, nextOffset.y, { skipRoutingRefresh });
    onPreviewMission(next, { skipRoutingRefresh: Boolean(isPlacedZone && draggingRef.current) });
    return next;
  };

  const setMoveOffset = (nextOffset: { x: number; y: number }) => {
    resolveSeqRef.current++;
    currentRef.current.moveOffset = nextOffset;
    setMoveOffsetState(nextOffset);
    pendingOffsetRef.current = nextOffset;
    if (offsetFrameRef.current !== null) return;
    offsetFrameRef.current = requestAnimationFrame(() => {
      offsetFrameRef.current = null;
      const pending = pendingOffsetRef.current;
      pendingOffsetRef.current = null;
      if (pending) applyMoveOffset(pending);
    });
  };
  const flushMoveOffset = () => {
    if (offsetFrameRef.current !== null) cancelAnimationFrame(offsetFrameRef.current);
    offsetFrameRef.current = null;
    const pending = pendingOffsetRef.current;
    pendingOffsetRef.current = null;
    if (pending) return applyMoveOffset(pending);
    const { movingTarget: target, mission, moveOffset: currentOffset } = currentRef.current;
    return target
      ? translateMissionTargetXY(baseMissionRef.current, target, currentOffset.x, currentOffset.y)
      : mission;
  };
  const discardMoveOffset = () => {
    if (offsetFrameRef.current !== null) cancelAnimationFrame(offsetFrameRef.current);
    offsetFrameRef.current = null;
    pendingOffsetRef.current = null;
  };

  const startMoveTarget = (target: MissionMoveTarget) => (
    resolveSeqRef.current++,
    discardMoveOffset(),
    input.onCancelPreview(),
    (baseMissionRef.current = input.mission),
    setMovingTarget(target),
    (currentRef.current.moveOffset = { x: 0, y: 0 }),
    setMoveOffsetState({ x: 0, y: 0 }),
    setMoveError(null),
    input.onDetailEditStateChange(true)
  );
  const finish = () => (
    setMovingTarget(null),
    currentRef.current.onTargetMoveBridgeChange?.(null),
    currentRef.current.onDetailEditStateChange(false)
  );
  const cancelPreview = () => currentRef.current.onCancelPreview();
  const cancelMoveTarget = () => (resolveSeqRef.current++, discardMoveOffset(), cancelPreview(), finish());

  const resolveZone = async (mission: StudioMission, target: MissionMoveTarget) => {
    const { exclusionResolver: resolver } = currentRef.current;
    if (!isMoveZoneTargetKind(target.kind)) return { mission, ok: true as const };
    const zone = mission.avoids.find((item) => item.id === target.id);
    if (!zone?.placement) return { mission, ok: true as const };
    if (!resolver?.isWorldActive || !resolver.worldIdentity)
      return {
        mission,
        ok: false as const,
        error: "Load the matching ground/World surface to resolve this moved zone.",
      };
    const placement = zone.placement;
    const expectedSeq = resolveSeqRef.current;
    return new Promise<ResolveMoveResult>((resolve) => {
      void resolveEditedAvoidRequest({
        zone,
        mode: placement.mode,
        minimumGapM: placement.minimumGapM,
        heightM: zone.heightM ?? 15,
        expectedSeq,
        getSeq: () => resolveSeqRef.current,
        getLatest: () => zone,
        queryRay: (ray) => resolver.queryRay(ray),
        resolvePlacement: (request) => resolver.resolvePlacement(request),
        forceResnapSurface: true,
        onFail: () =>
          resolve({ mission, ok: false as const, error: "Some zone corners fall outside the ground/World surface." }),
        onResolved: (result) => {
          if (!result.ok) return resolve({ mission, ok: false as const, error: result.diagnostic.message });
          const next = { ...mission, avoids: mission.avoids.map((item) => (item.id === zone.id ? result.zone : item)) };
          resolve(
            avoidConflictsWithTakeoff(next, result.zone)
              ? { mission: next, ok: false as const, error: "The moved zone conflicts with take-off." }
              : { mission: next, ok: true as const },
          );
        },
      });
    });
  };

  const onDragStart = () => (
    resolveSeqRef.current++,
    (draggingRef.current = true),
    (dragStartOffsetRef.current = currentRef.current.moveOffset)
  );
  const onDragDelta = (dx: number, dy: number) => {
    const next = {
      x: Math.round((dragStartOffsetRef.current.x + dx) * 10) / 10,
      y: Math.round((dragStartOffsetRef.current.y + dy) * 10) / 10,
    };
    if (next.x === currentRef.current.moveOffset.x && next.y === currentRef.current.moveOffset.y) return;
    setMoveOffset(next);
    setMoveError(null);
  };
  const onDragEnd = () => {
    draggingRef.current = false;
    const preview = flushMoveOffset();
    const { movingTarget: target } = currentRef.current;
    if (!target || !isMoveZoneTargetKind(target.kind)) return;
    const seq = ++resolveSeqRef.current;
    void resolveZone(preview, target).then((resolved) => {
      if (resolveSeqRef.current !== seq) return;
      if (!resolved.ok) return setMoveError(resolved.error);
      currentRef.current.onPreviewMission(resolved.mission);
    });
  };
  useEffect(() => {
    const target = movingTarget;
    input.onTargetMoveBridgeChange?.(
      target
        ? {
            target,
            referenceAltM: resolveMoveReferenceAltitude(baseMissionRef.current, target),
            onDragStart,
            onDragDelta,
            onDragEnd,
          }
        : null,
    );
    return () => input.onTargetMoveBridgeChange?.(null);
  }, [movingTarget, input.onTargetMoveBridgeChange]);
  useEffect(() => () => discardMoveOffset(), []);
  const commitMoveTarget = async () => {
    if (!movingTarget) return;
    flushMoveOffset();
    const target = movingTarget;
    const latestOffset = currentRef.current.moveOffset;
    const candidate = translateMissionTargetXY(baseMissionRef.current, target, latestOffset.x, latestOffset.y);
    const seq = ++resolveSeqRef.current;
    const resolved = await resolveZone(candidate, target);
    if (resolveSeqRef.current !== seq) return;
    if (!resolved.ok) return setMoveError(resolved.error);
    input.onCommitPreview(resolved.mission, `${resolveMoveTargetLabel(baseMissionRef.current, target)} moved.`);
    finish();
  };
  const kindLabel =
    movingTarget?.kind === "avoid"
      ? "zone"
      : movingTarget?.kind === "inclusion"
        ? "inclusion zone"
        : movingTarget?.kind === "noLanding"
          ? "no-landing zone"
          : (movingTarget?.kind ?? "target");
  return {
    movingTarget,
    moveOffset,
    moveError,
    kindLabel,
    setMoveOffset,
    applyMoveOffset,
    startMoveTarget,
    cancelMoveTarget,
    commitMoveTarget,
  };
}
