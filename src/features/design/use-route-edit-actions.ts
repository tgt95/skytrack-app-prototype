import { useCallback, useEffect, useRef, useState } from "react";
import { getMissionRoutes, type MissionArea, type MissionRouteMeta, type StudioMission } from "@/domain/mission-model";
import type { EditedAvoidRuler } from "./exclusion-edit-ruler";

type Waypoint = StudioMission["waypoints"][number];
type Preview = (mission: StudioMission) => void;

function authoredRouteWaypoints(mission: StudioMission, routeId: string): Waypoint[] {
  const firstRouteId = getMissionRoutes(mission)[0]?.id;
  return mission.waypoints.filter(
    (waypoint) =>
      !waypoint.generatedByArea && !waypoint.generatedByAvoid && (waypoint.routeId ?? firstRouteId) === routeId,
  );
}

export const routeFloorM = (waypoints: readonly Waypoint[], fallback: number) =>
  Math.max(0, waypoints.length ? Math.min(...waypoints.map((waypoint) => waypoint.z)) : fallback);

export function shiftRouteWaypointsToFloor(mission: StudioMission, routeId: string, floorM: number): StudioMission {
  const authored = authoredRouteWaypoints(mission, routeId);
  const currentFloor = routeFloorM(authored, mission.takeoffAltM);
  const nextFloor = Math.max(0, Number.isFinite(floorM) ? floorM : 0);
  const delta = nextFloor - currentFloor;
  const ids = new Set(authored.map((waypoint) => waypoint.id));
  return {
    ...mission,
    waypoints: mission.waypoints.map((waypoint) =>
      ids.has(waypoint.id) ? { ...waypoint, z: Math.max(0, Math.round((waypoint.z + delta) * 10) / 10) } : waypoint,
    ),
  };
}

export function useRouteEditActions(options: {
  mission: StudioMission;
  worldType: "2D" | "3D";
  editingAreaId: string | null;
  editingAvoidId: string | null;
  areaDraft: MissionArea | null;
  previewAreaDraft: (id: string, draft: MissionArea) => void;
  onPreviewMission: Preview;
  onCommitPreview: (mission: StudioMission, label?: string) => void;
  onCancelPreview: () => void;
  onDetailEditStateChange: (active: boolean) => void;
  setEditingAvoidId: (id: string | null) => void;
  setAvoidDraft: (avoid: null) => void;
  onEditedAvoidRulerChange?: (ruler: EditedAvoidRuler | null) => void;
}) {
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const missionRef = useRef(options.mission);
  const areaRef = useRef({ draft: options.areaDraft, preview: options.previewAreaDraft });
  missionRef.current = options.mission;
  areaRef.current = { draft: options.areaDraft, preview: options.previewAreaDraft };
  const startRouteEdit = (route: MissionRouteMeta) => {
    if (options.editingAreaId !== null || options.editingAvoidId !== null) options.onCancelPreview();
    options.setEditingAvoidId(null);
    options.setAvoidDraft(null);
    options.onDetailEditStateChange(true);
    setEditingRouteId(route.id);
  };
  const cancelRouteEdit = () => {
    options.onCancelPreview();
    setEditingRouteId(null);
    options.onDetailEditStateChange(false);
  };
  const clearRouteEditState = () => setEditingRouteId(null);
  const commitRouteEdit = () => {
    options.onCommitPreview(missionRef.current, "Route floor altitude updated.");
    setEditingRouteId(null);
    options.onDetailEditStateChange(false);
  };
  const previewRouteFloor = useCallback(
    (routeId: string, floorM: number) => {
      options.onPreviewMission(shiftRouteWaypointsToFloor(missionRef.current, routeId, floorM));
    },
    [options.onPreviewMission],
  );
  const changeAreaFloor = useCallback((floorM: number) => {
    const latest = areaRef.current.draft;
    if (latest) areaRef.current.preview(latest.id, { ...latest, baseAltM: Math.max(0, Math.round(floorM * 10) / 10) });
  }, []);
  useEffect(() => {
    if (options.editingAvoidId !== null && editingRouteId === null) return;
    const area = options.editingAreaId !== null && options.worldType === "3D" ? options.areaDraft : null;
    if (area) {
      options.onEditedAvoidRulerChange?.({
        valueM: Math.max(0, area.baseAltM ?? 0),
        min: 0,
        points: area.points.map(({ x, y }) => ({ x, y })),
        onChange: changeAreaFloor,
      });
      return;
    }
    const route =
      editingRouteId && options.worldType === "3D"
        ? getMissionRoutes(options.mission).find((r) => r.id === editingRouteId)
        : null;
    if (route) {
      const points = authoredRouteWaypoints(options.mission, route.id);
      const valueM = routeFloorM(points, options.mission.takeoffAltM);
      options.onEditedAvoidRulerChange?.({
        valueM,
        min: 0,
        points: points.length
          ? points.map(({ x, y }) => ({ x, y }))
          : [{ x: options.mission.spawn.x, y: options.mission.spawn.y }],
        onChange: (floorM) => previewRouteFloor(route.id, floorM),
      });
      return;
    }
    options.onEditedAvoidRulerChange?.(null);
  }, [
    options.editingAvoidId,
    options.editingAreaId,
    options.areaDraft,
    options.mission,
    options.worldType,
    options.onEditedAvoidRulerChange,
    editingRouteId,
    previewRouteFloor,
    changeAreaFloor,
  ]);
  return { editingRouteId, startRouteEdit, cancelRouteEdit, clearRouteEditState, commitRouteEdit, previewRouteFloor };
}
