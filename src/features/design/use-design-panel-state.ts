import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_RECON_FLIGHT_SETTINGS,
  getMissionRoutes,
  getMissionSequence,
  sameSurfaceIdentity,
  type AvoidZone,
  type MissionArea,
  type ReconFlightSettings,
} from "@/domain/mission-model";
import { avoidConflictsWithTakeoff } from "@/domain/exclusion-takeoff";
import {
  canSaveEditedAvoidZone,
  initialEditPlacementState,
  type ExclusionEditPlacementState,
} from "@/features/studio/exclusion-placement-state";
import type { AvoidEditPlacementProps } from "@/features/design/panels/avoid-edit-panel";
import type { DesignPanelProps } from "./design-panel";
import { useAreaEditActions } from "./use-area-edit-actions";
import { useRouteEditActions } from "./use-route-edit-actions";
import {
  beginEditedAvoidResolve,
  clearAvoidPlacementResolved,
  editedAvoidRulerValue,
  resolveEditedAvoidRequest,
  syncExternalAvoidById,
  resolvingEditedPlacementState,
  mergedEditedPlacementState,
  withEditedAvoidFloor,
  type EditedAvoidRuler,
} from "./exclusion-edit-ruler";
export { applyResolvedAvoidPlacement, clearAvoidPlacementResolved } from "./exclusion-edit-ruler";
type ReconTarget = { kind: "route" | "area"; id: string };
type GrabPreview = { id: string; order: string[] };
type Inputs = Pick<
  DesignPanelProps,
  "mission" | "sequence" | "handlers" | "exclusionResolver" | "onEditedAvoidRulerChange"
>;
export default function useDesignPanelState({
  mission: missionProps,
  sequence,
  handlers,
  exclusionResolver,
  onEditedAvoidRulerChange,
}: Inputs) {
  const { mission, transfers } = missionProps;
  const { worldType } = missionProps;
  const { onPreviewMission, onCommitPreview, onCancelPreview, onReorderWaypoint } = sequence;
  const { onAnnounce } = handlers;
  const routes = getMissionRoutes(mission);
  const missionSequence = getMissionSequence(mission);
  const isFinalSequenceItem = (type: "route" | "area", id: string) => {
    const last = missionSequence[missionSequence.length - 1];
    return last?.type === type && last.id === id;
  };
  const transferFrom = (fromType: "route" | "area", fromId: string) =>
    transfers.find((transfer) => transfer.fromType === fromType && transfer.fromId === fromId);
  const [grab, setGrab] = useState<GrabPreview | null>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);
  const [editingAvoidId, setEditingAvoidId] = useState<string | null>(null);
  const [areaDraft, setAreaDraft] = useState<MissionArea | null>(null);
  const [avoidDraft, setAvoidDraftState] = useState<AvoidZone | null>(null);
  const avoidDraftRef = useRef<AvoidZone | null>(null);
  const lastPreviewedAvoidRef = useRef<AvoidZone | null>(null);
  const setAvoidDraft = (next: AvoidZone | null) => {
    avoidDraftRef.current = next;
    setAvoidDraftState(next);
  };
  const areaEdit = useAreaEditActions({
    mission,
    editingAvoidId,
    onCancelPreview,
    onDetailEditStateChange: handlers.onDetailEditStateChange,
    onPreviewMission,
    onCommitPreview,
    setEditingAreaId,
    setEditingAvoidId,
    setAreaDraft,
    setAvoidDraft,
  });
  const routeEdit = useRouteEditActions({
    mission,
    worldType,
    editingAreaId,
    editingAvoidId,
    areaDraft,
    previewAreaDraft: areaEdit.previewAreaDraft,
    onPreviewMission,
    onCommitPreview,
    onCancelPreview,
    onDetailEditStateChange: handlers.onDetailEditStateChange,
    setEditingAvoidId,
    setAvoidDraft,
    onEditedAvoidRulerChange,
  });
  const startRouteEdit = (route: Parameters<typeof routeEdit.startRouteEdit>[0]) => {
    if (editingAreaId !== null) onCancelPreview();
    setEditingAreaId(null);
    setAreaDraft(null);
    routeEdit.startRouteEdit(route);
  };
  const [editPlacement, setEditPlacement] = useState<ExclusionEditPlacementState | null>(null);
  const editPlacementRef = useRef(editPlacement);
  editPlacementRef.current = editPlacement;
  const editPlacementSeqRef = useRef(0);
  const [reconTarget, setReconTarget] = useState<ReconTarget | null>(null);
  const [reconDraft, setReconDraft] = useState<ReconFlightSettings>(DEFAULT_RECON_FLIGHT_SETTINGS);
  const isCollapsed = (key: string) => collapsed.includes(key);
  const toggleCollapsed = (key: string) =>
    setCollapsed((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  const missionIds = mission.waypoints.map((w) => w.id);
  const grabValid =
    grab?.order.length === missionIds.length && grab.order.every((id) => missionIds.includes(id)) ? grab : null;
  const orderedWaypoints = grabValid
    ? grabValid.order.flatMap((id) => mission.waypoints.find((w) => w.id === id) ?? [])
    : mission.waypoints;
  const defaultRecon = (enabled = false): ReconFlightSettings => ({ ...DEFAULT_RECON_FLIGHT_SETTINGS, enabled });
  const routeRecon = (routeId: string) => routes.find((r) => r.id === routeId)?.reconnaissance ?? defaultRecon(false);
  const areaRecon = (areaId: string) =>
    mission.areas.find((a) => a.id === areaId)?.reconnaissance ?? defaultRecon(true);
  const openReconSettings = (kind: ReconTarget["kind"], id: string, value: ReconFlightSettings) => {
    setReconDraft({ ...value });
    setReconTarget({ kind, id });
  };
  const updateReconDraft = (settings: ReconFlightSettings) => {
    setReconDraft(settings);
    if (!reconTarget) return;
    onPreviewMission(
      reconTarget.kind === "route"
        ? {
            ...mission,
            routes: (mission.routes ?? []).map((r) =>
              r.id === reconTarget.id ? { ...r, reconnaissance: settings } : r,
            ),
          }
        : {
            ...mission,
            areas: mission.areas.map((a) => (a.id === reconTarget.id ? { ...a, reconnaissance: settings } : a)),
          },
    );
  };
  const cancelReconSettings = () => {
    onCancelPreview();
    setReconTarget(null);
  };
  const commitReconSettings = () => {
    if (!reconTarget) return;
    const next =
      reconTarget.kind === "route"
        ? {
            ...mission,
            routes: (mission.routes ?? []).map((r) =>
              r.id === reconTarget.id ? { ...r, reconnaissance: reconDraft } : r,
            ),
          }
        : {
            ...mission,
            areas: mission.areas.map((a) => (a.id === reconTarget.id ? { ...a, reconnaissance: reconDraft } : a)),
          };
    onCommitPreview(next, "Reconnaissance settings updated.");
    setReconTarget(null);
  };
  useEffect(() => {
    if (worldType === "3D" && reconTarget) cancelReconSettings();
  }, [worldType, reconTarget, onCancelPreview]);
  const pickUpWaypoint = (id: string) => {
    if (grabValid && grabValid.id !== id) return;
    const waypoint = mission.waypoints.find((item) => item.id === id);
    setGrab({ id, order: mission.waypoints.map((item) => item.id) });
    onAnnounce(
      `Waypoint ${waypoint?.seq ?? ""} picked up. Use ArrowUp and ArrowDown to reorder, Space to drop, Escape to cancel.`,
    );
  };
  const previewMoveWaypoint = (id: string, direction: -1 | 1) => {
    const preview = grabValid;
    if (!preview || preview.id !== id) return;
    const currentIndex = preview.order.indexOf(id);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= preview.order.length) return;
    const order = [...preview.order];
    const [moved] = order.splice(currentIndex, 1);
    if (!moved) return;
    order.splice(nextIndex, 0, moved);
    setGrab({ id, order });
    const waypoint = mission.waypoints.find((item) => item.id === id);
    onAnnounce(
      `Waypoint ${waypoint?.seq ?? ""} moved to position ${nextIndex + 1} of ${order.length}. Press Space to drop, Escape to cancel.`,
    );
  };
  const dropPreviewWaypoint = (id: string) => {
    const preview = grabValid;
    const waypoint = mission.waypoints.find((item) => item.id === id);
    setGrab(null);
    if (!preview || preview.id !== id) return;
    const toIndex = preview.order.indexOf(id);
    onReorderWaypoint(id, toIndex);
    onAnnounce(`Waypoint ${waypoint?.seq ?? ""} dropped at position ${toIndex + 1} of ${preview.order.length}.`);
  };
  const cancelPreviewWaypoint = (id: string) => {
    const preview = grabValid;
    setGrab(null);
    const waypoint = mission.waypoints.find((item) => item.id === id);
    if (!waypoint) {
      onAnnounce("Reorder cancelled.");
      return;
    }
    const originalIndex = mission.waypoints.findIndex((item) => item.id === id);
    const shownIndex = preview?.id === id ? preview.order.indexOf(id) : originalIndex;
    onAnnounce(
      shownIndex !== originalIndex
        ? `Reorder cancelled. Waypoint ${waypoint.seq} restored to position ${originalIndex + 1} of ${mission.waypoints.length}.`
        : "Reorder cancelled.",
    );
  };
  const startEditPlacement = (zone: AvoidZone) => {
    editPlacementSeqRef.current += 1;
    setEditPlacement(initialEditPlacementState(zone));
  };
  const startAvoidEdit = (zone: AvoidZone) => {
    if (editingAreaId !== null) onCancelPreview();
    setEditingAreaId(null);
    setAreaDraft(null);
    handlers.onDetailEditStateChange(true);
    setEditingAvoidId(zone.id);
    startEditPlacement(zone);
    setAvoidDraft({
      ...zone,
      type: zone.type ?? "obstacle",
      heightM: zone.heightM ?? 15,
      clearanceM: zone.clearanceM ?? 2,
    });
  };
  const clearEditPlacement = () => {
    editPlacementSeqRef.current += 1;
    setEditPlacement(null);
  };
  const previewAvoidDraft = (next: AvoidZone) => {
    lastPreviewedAvoidRef.current = next;
    setAvoidDraft(next);
    onPreviewMission({ ...mission, avoids: mission.avoids.map((item) => (item.id === next.id ? next : item)) });
  };
  useEffect(() => {
    if (editingAvoidId !== null)
      syncExternalAvoidById(mission.avoids, editingAvoidId, lastPreviewedAvoidRef, setAvoidDraft, setEditPlacement);
  }, [editingAvoidId, mission.avoids]);
  const resolveEditedAvoid = (zone: AvoidZone, mode: "surface" | "offset", minimumGapM: number, heightM: number) => {
    const fail = (status: ExclusionEditPlacementState["status"], code: string, message: string, clear = true) => {
      setEditPlacement({ mode, minimumGapM, status, resolved: null, diagnostic: { code, message } });
      if (clear && zone.placement) {
        previewAvoidDraft(
          clearAvoidPlacementResolved({ ...zone, heightM, placement: { ...zone.placement, mode, minimumGapM } }),
        );
      }
    };
    if (!zone.placement) {
      return fail(
        "error",
        "UNSUPPORTED_PLACEMENT",
        "This legacy zone has no 3D surface anchors. Redraw it on the 3D World to enable surface placement.",
        false,
      );
    }
    if (!exclusionResolver?.isWorldActive || !exclusionResolver.worldIdentity) {
      return fail("error", "NOT_READY", "Load the matching 3D World to recompute surface placement.");
    }
    if (!sameSurfaceIdentity(zone.placement.source, exclusionResolver.worldIdentity)) {
      return fail(
        "stale",
        "STALE_WORLD",
        "This zone belongs to a different World revision. Redraw it on the current World.",
      );
    }
    const expectedSeq = ++editPlacementSeqRef.current;
    const resolving = beginEditedAvoidResolve(zone, mode, minimumGapM, heightM);
    setEditPlacement(resolvingEditedPlacementState(mode, minimumGapM, resolving.resolved));
    previewAvoidDraft(resolving.zone);
    void resolveEditedAvoidRequest({
      zone,
      mode,
      minimumGapM,
      heightM,
      expectedSeq,
      getSeq: () => editPlacementSeqRef.current,
      getLatest: () => avoidDraftRef.current,
      queryRay: (ray) => exclusionResolver.queryRay(ray),
      resolvePlacement: (request) => exclusionResolver.resolvePlacement(request),
      onFail: () =>
        fail("error", "INVALID_SEED", "All polygon corners must lie over the 3D World surface to attach to surface."),
      onResolved: (merged) => {
        setEditPlacement(mergedEditedPlacementState(mode, minimumGapM, merged));
        previewAvoidDraft(merged.zone);
      },
    }).catch(() =>
      fail("error", "INVALID_SEED", "Could not resolve Exclusion zone placement against the 3D World surface."),
    );
  };
  const resolveEditedAvoidRef = useRef(resolveEditedAvoid);
  resolveEditedAvoidRef.current = resolveEditedAvoid;
  const onEditedAvoidFloorChange = useCallback((floorM: number) => {
    const latest = avoidDraftRef.current;
    const placement = editPlacementRef.current;
    if (!latest || placement?.mode !== "offset") return;
    resolveEditedAvoidRef.current(
      withEditedAvoidFloor(latest, floorM),
      "offset",
      placement.minimumGapM,
      latest.heightM ?? 15,
    );
  }, []);
  useEffect(() => {
    const active =
      missionProps.worldType === "3D" &&
      editingAvoidId !== null &&
      avoidDraft !== null &&
      editPlacement?.mode === "offset";
    if (!active || !avoidDraft || !onEditedAvoidRulerChange) {
      onEditedAvoidRulerChange?.(null);
      return;
    }
    const bridge: EditedAvoidRuler = {
      valueM: editedAvoidRulerValue(
        avoidDraft,
        editPlacement?.status === "resolving" && editPlacement.mode === "offset",
      ),
      points: avoidDraft.points.map(({ x, y }) => ({ x, y })),
      onChange: onEditedAvoidFloorChange,
    };
    onEditedAvoidRulerChange(bridge);
  }, [
    missionProps.worldType,
    editingAvoidId,
    avoidDraft,
    editPlacement?.mode,
    onEditedAvoidRulerChange,
    onEditedAvoidFloorChange,
  ]);
  useEffect(() => () => onEditedAvoidRulerChange?.(null), [onEditedAvoidRulerChange]);
  const syncAvoidDraftChange = (nextDraft: AvoidZone) => {
    const heightChanged = (avoidDraftRef.current?.heightM ?? 15) !== (nextDraft.heightM ?? 15);
    if (heightChanged && editPlacement?.mode && nextDraft.placement) {
      resolveEditedAvoid(nextDraft, editPlacement.mode, editPlacement.minimumGapM, nextDraft.heightM ?? 15);
      return;
    }
    previewAvoidDraft(nextDraft);
  };
  const avoidEditPlacementProps: AvoidEditPlacementProps | undefined =
    avoidDraft && editPlacement
      ? (() => {
          const gate = canSaveEditedAvoidZone(avoidDraft, editPlacement);
          const takeoffBlocked = avoidConflictsWithTakeoff(mission, avoidDraft);
          const statusMessage =
            editPlacement.status === "resolving"
              ? "Resolving updated placement volume..."
              : (editPlacement.diagnostic?.message ??
                (editPlacement.mode === null
                  ? "Legacy zone. Choose a placement mode to switch to 3D surface placement."
                  : null));
          return {
            mode: editPlacement.mode,
            minimumGapM: editPlacement.minimumGapM,
            floorAltitudeM: editedAvoidRulerValue(
              avoidDraft,
              editPlacement.status === "resolving" && editPlacement.mode === "offset",
            ),
            status: editPlacement.status,
            statusMessage: takeoffBlocked
              ? "Exclusion overlaps a drone Take-off or climb. Move Take-off or resize the zone."
              : statusMessage,
            canSave: gate.ok && !takeoffBlocked,
            onModeChange: (mode) => {
              const latest = avoidDraftRef.current ?? avoidDraft;
              resolveEditedAvoid(latest, mode, editPlacement.minimumGapM, latest.heightM ?? 15);
            },
            onMinimumGapChange: (meters) => {
              const clamped = Math.max(0, Number.isFinite(meters) ? meters : 0);
              const latest = avoidDraftRef.current ?? avoidDraft;
              if (editPlacement.mode) resolveEditedAvoid(latest, editPlacement.mode, clamped, latest.heightM ?? 15);
            },
            onFloorAltitudeChange: onEditedAvoidFloorChange,
          };
        })()
      : undefined;
  const cancelAvoidEdit = () => {
    sequence.onCancelPreview();
    clearEditPlacement();
    setEditingAvoidId(null);
    setAvoidDraft(null);
    handlers.onDetailEditStateChange(false);
  };
  const commitAvoidEdit = (nextDraft: AvoidZone) => {
    if (avoidEditPlacementProps && !avoidEditPlacementProps.canSave) return;
    sequence.onCommitPreview(
      { ...mission, avoids: mission.avoids.map((z) => (z.id === nextDraft.id ? nextDraft : z)) },
      "Exclusion zone updated.",
    );
    clearEditPlacement();
    setEditingAvoidId(null);
    setAvoidDraft(null);
    handlers.onDetailEditStateChange(false);
  };
  return {
    routes,
    missionSequence,
    isFinalSequenceItem,
    transferFrom,
    collapsed,
    isCollapsed,
    toggleCollapsed,
    editingAreaId,
    setEditingAreaId,
    editingAvoidId,
    setEditingAvoidId,
    areaDraft,
    setAreaDraft,
    ...areaEdit,
    routeEdit: { ...routeEdit, startRouteEdit },
    avoidDraft,
    setAvoidDraft,
    startEditPlacement,
    startAvoidEdit,
    clearEditPlacement,
    syncAvoidDraftChange,
    cancelAvoidEdit,
    commitAvoidEdit,
    avoidEditPlacementProps,
    reconTarget,
    reconDraft,
    openReconSettings,
    updateReconDraft,
    cancelReconSettings,
    commitReconSettings,
    routeRecon,
    areaRecon,
    grabValid,
    orderedWaypoints,
    pickUpWaypoint,
    previewMoveWaypoint,
    dropPreviewWaypoint,
    cancelPreviewWaypoint,
  };
}
