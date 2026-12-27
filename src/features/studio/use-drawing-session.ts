import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { EnuPoint, SceneTool, StudioMission, ZoneTool } from "@/domain/mission-model";
import { isValidRing, isZoneTool } from "@/domain/mission-model";
import { readMissionDesignPreferences } from "@/shared/mission-design-preferences";
import { createDraftHoverScheduler } from "./draft-hover-scheduler";

export type PendingMissionPoint = EnuPoint & { z?: number };
export type PendingMissionShape = "polygon" | "cylinder";
export type FinishPending = (
  points?: PendingMissionPoint[],
  shape?: PendingMissionShape,
  center?: EnuPoint,
  radiusM?: number,
) => void;

export interface DraftAreaSettings {
  lineSpacingM: number;
  orientationDeg: number;
  paddingM: number;
}

export interface DraftAvoidSettings {
  type: "obstacle" | "privacy";
  heightM: number;
  clearanceM: number;
}

interface UseDrawingSessionArgs {
  say: (message: string) => void;
  worldType: StudioMission["worldType"];
}

function clampPendingCoordinate(value: number, worldType: StudioMission["worldType"]): number {
  return worldType === "2D" ? value : Math.max(-2000, Math.min(2000, value));
}

function isDraftTool(tool: SceneTool): boolean {
  return tool === "area" || isZoneTool(tool);
}

export function useDrawingSession({ say, worldType }: UseDrawingSessionArgs) {
  const [tool, setToolState] = useState<SceneTool>("select");
  const [homeTargetDroneId, setHomeTargetDroneId] = useState<string | null>(null);
  const [landTargetDroneId, setLandTargetDroneId] = useState<string | null>(null);
  const [zoneMode, setZoneMode] = useState<ZoneTool>("avoid");
  const [pending, setPendingState] = useState<PendingMissionPoint[]>([]);
  const [pendingShape, setPendingShape] = useState<PendingMissionShape>("polygon");
  const [draftCursor, setDraftCursorState] = useState<EnuPoint | null>(null);
  const [closeDraftAtStart, setCloseDraftAtStartState] = useState(false);
  const finishPendingRef = useRef<FinishPending>(() => undefined);
  const [drawingAltM, setDrawingAltM] = useState(2.0);
  const [draftAreaSettings, setDraftAreaSettings] = useState<DraftAreaSettings>({
    lineSpacingM: readMissionDesignPreferences().areaLineSpacingM,
    orientationDeg: 0,
    paddingM: 0,
  });
  const [draftAvoidSettings, setDraftAvoidSettings] = useState<DraftAvoidSettings>({
    type: "obstacle",
    heightM: 15,
    clearanceM: 2,
  });
  const toolRef = useRef(tool);
  const hoverSchedulerRef = useRef<ReturnType<typeof createDraftHoverScheduler<EnuPoint>> | null>(null);
  if (!hoverSchedulerRef.current) {
    hoverSchedulerRef.current = createDraftHoverScheduler((value) => {
      setDraftCursorState(value.point);
      setCloseDraftAtStartState(value.point !== null && value.nearStart && isValidRing(pendingRef.current));
    });
  }
  const hoverScheduler = hoverSchedulerRef.current;
  const pendingRef = useRef(pending);
  pendingRef.current = pending;

  useEffect(() => {
    hoverScheduler.activate();
    return () => hoverScheduler.dispose();
  }, [hoverScheduler]);

  const setTool = useCallback<Dispatch<SetStateAction<SceneTool>>>(
    (next) => {
      hoverScheduler.cancel();
      const resolved = typeof next === "function" ? next(toolRef.current) : next;
      toolRef.current = resolved;
      setToolState(resolved);
    },
    [hoverScheduler],
  );

  const setPending = useCallback<Dispatch<SetStateAction<PendingMissionPoint[]>>>(
    (next) => {
      hoverScheduler.cancel();
      setPendingState(next);
    },
    [hoverScheduler],
  );

  const setDraftCursor = useCallback<Dispatch<SetStateAction<EnuPoint | null>>>(
    (next) => {
      hoverScheduler.cancel();
      setDraftCursorState(next);
    },
    [hoverScheduler],
  );

  const setCloseDraftAtStart = useCallback<Dispatch<SetStateAction<boolean>>>(
    (next) => {
      hoverScheduler.cancel();
      setCloseDraftAtStartState(next);
    },
    [hoverScheduler],
  );

  const onDraftHover = useCallback(
    (point: EnuPoint | null, nearStart: boolean) => {
      if (!isDraftTool(toolRef.current)) return;
      hoverScheduler.schedule({ point, nearStart });
    },
    [hoverScheduler],
  );

  const onPendingPositionChange = useCallback(
    (index: number, x: number, y: number) => {
      setPending((prev) => {
        if (index < 0 || index >= prev.length) return prev;
        const next = [...prev];
        const cur = next[index];
        if (!cur) return prev;
        next[index] = {
          ...cur,
          x: Math.round(clampPendingCoordinate(x, worldType) * 10) / 10,
          y: Math.round(clampPendingCoordinate(y, worldType) * 10) / 10,
        };
        return next;
      });
    },
    [setPending, worldType],
  );

  const onPendingAltitudeChange = useCallback(
    (index: number, z: number) => {
      setPending((prev) => {
        if (index < 0 || index >= prev.length) return prev;
        const next = [...prev];
        const cur = next[index];
        if (!cur) return prev;
        next[index] = { ...cur, z: Math.round(Math.max(0, z) * 100) / 100 };
        return next;
      });
    },
    [setPending],
  );

  const onRemovePendingPoint = useCallback(
    (index: number) => {
      setPending((prev) => {
        if (index < 0 || index >= prev.length) return prev;
        return prev.filter((_, pointIndex) => pointIndex !== index);
      });
      setCloseDraftAtStart(false);
      say(`Draft waypoint ${index + 1} removed.`);
    },
    [say, setCloseDraftAtStart, setPending],
  );

  const onInsertPendingPoint = useCallback(
    (index: number, point: EnuPoint & { z: number }) => {
      setPending((prev) => {
        const placedPoint = {
          x: Math.round(clampPendingCoordinate(point.x, worldType) * 10) / 10,
          y: Math.round(clampPendingCoordinate(point.y, worldType) * 10) / 10,
          z:
            toolRef.current === "route"
              ? Math.round(Math.max(0, point.z) * 100) / 100
              : Math.round(point.z * 100) / 100,
        };
        return [...prev.slice(0, index), placedPoint, ...prev.slice(index)];
      });
    },
    [setPending, worldType],
  );

  const cancelPending = useCallback(() => {
    setPending([]);
    setDraftCursor(null);
    setCloseDraftAtStart(false);
    setTool("select");
    say("Drawing cancelled.");
  }, [say, setCloseDraftAtStart, setDraftCursor, setPending, setTool]);

  const draftActions = {
    clearPending: useCallback(() => setPending([]), [setPending]),
    clearCursor: useCallback(() => setDraftCursor(null), [setDraftCursor]),
    clearClosure: useCallback(() => setCloseDraftAtStart(false), [setCloseDraftAtStart]),
    selectPolygon: useCallback(() => setPendingShape("polygon"), [setPendingShape]),
  };

  const selectZoneMode = useCallback(
    (next: ZoneTool) => {
      setZoneMode(next);
      setPending([]);
      setPendingShape("polygon");
      setDraftCursor(null);
      setCloseDraftAtStart(false);
      setTool(next);
    },
    [setCloseDraftAtStart, setDraftCursor, setPending, setTool],
  );

  return {
    tool,
    setTool,
    homeTargetDroneId,
    setHomeTargetDroneId,
    landTargetDroneId,
    setLandTargetDroneId,
    zoneMode,
    selectZoneMode,
    pending,
    setPending,
    pendingShape,
    setPendingShape,
    draftCursor,
    setDraftCursor,
    closeDraftAtStart,
    setCloseDraftAtStart,
    finishPendingRef,
    drawingAltM,
    setDrawingAltM,
    draftAreaSettings,
    setDraftAreaSettings,
    draftAvoidSettings,
    setDraftAvoidSettings,
    onDraftHover,
    onPendingPositionChange,
    onPendingAltitudeChange,
    onRemovePendingPoint,
    onInsertPendingPoint,
    cancelPending,
    draftActions,
  };
}
