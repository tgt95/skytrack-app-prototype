import { useEffect, useRef } from "react";
import type { ActiveTargetMoveBridge } from "@/features/design/target-move-bridge";
import type { StudioMission } from "@/domain/mission-model";

type EnuPoint = { x: number; y: number };
type PickPlaneEnu = (clientX: number, clientY: number, altitudeM: number) => EnuPoint | null;

export function resolveTargetMoveWheelZoomFactor(
  deltaY: number,
  zoomDirection: "natural" | "reversed" = "natural",
): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 0;
  const isZoomIn = deltaY < 0 !== (zoomDirection === "reversed");
  return (isZoomIn ? 1 : -1) * Math.min(1, Math.max(0.15, Math.abs(deltaY) * 0.005));
}

export function createTargetMoveDragController(bridge: ActiveTargetMoveBridge, pickPlaneEnu: PickPlaneEnu) {
  let start: EnuPoint | null = null;
  return {
    startDrag(button: number, clientX: number, clientY: number) {
      if (button !== 0) return false;
      start = pickPlaneEnu(clientX, clientY, bridge.referenceAltM);
      if (!start) return false;
      bridge.onDragStart?.();
      return true;
    },
    moveDrag(clientX: number, clientY: number) {
      if (!start) return;
      const current = pickPlaneEnu(clientX, clientY, bridge.referenceAltM);
      if (current) bridge.onDragDelta(current.x - start.x, current.y - start.y);
    },
    endDrag() {
      if (!start) return;
      start = null;
      bridge.onDragEnd?.();
    },
  };
}

export function TargetMoveOverlay({
  bridge,
  onAttachToScene,
  onSyncGuides,
  mission,
}: {
  bridge: ActiveTargetMoveBridge | null | undefined;
  mission: StudioMission;
  onAttachToScene?: (bridge: ActiveTargetMoveBridge | null) => void;
  onSyncGuides?: () => void;
}) {
  const onAttachRef = useRef(onAttachToScene);
  const onSyncGuidesRef = useRef(onSyncGuides);
  onAttachRef.current = onAttachToScene;
  onSyncGuidesRef.current = onSyncGuides;
  useEffect(() => {
    onAttachRef.current?.(bridge ?? null);
    return () => onAttachRef.current?.(null);
  }, [bridge]);
  useEffect(() => {
    if (bridge) onSyncGuidesRef.current?.();
  }, [bridge, mission]);
  if (!bridge) return null;
  return <div className="pointer-events-none absolute inset-0 z-2" data-testid="target-move-overlay" />;
}
