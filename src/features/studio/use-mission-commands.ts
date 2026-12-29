import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import {
  WORLDS,
  countDetours,
  selectMissionPrimaryDrone,
  removeMissionSequenceItem,
  type EnuPoint,
  type GeoOrigin,
  type MissionMapSceneLayer,
  type MissionTerrainLayer,
  type SceneSelection,
  type SceneTool,
  type StudioMission,
} from "@/domain/mission-model";
import { recomputeGeneratedMission, refreshAvoidDetours } from "@/domain/mission-generation";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { worldRevisionFor } from "@/features/library/database/world-management-store";
import type { MissionWorldOption } from "./studio-dialogs";
import type {
  DraftAreaSettings,
  DraftAvoidSettings,
  FinishPending,
  PendingMissionPoint,
  PendingMissionShape,
} from "./use-drawing-session";
import { useMissionPanelEdits } from "./use-mission-panel-edits";
import { useMissionWaypointCommands } from "./use-mission-waypoint-commands";
import { useMissionDrawingCommands } from "./use-mission-drawing-commands";
import type { StudioMissionDocumentAction } from "./mission-document";
import { missionWithWorldHome } from "./world-home-link";
import { clearMissionGeometry } from "@/domain/mission-site-change";
import { resolveMissionBlockCameraProfile } from "@/shared/drone-camera";

interface UseMissionCommandsArgs {
  mission: StudioMission;
  stage: "design" | "simulation";
  tool: SceneTool;
  setTool: Dispatch<SetStateAction<SceneTool>>;
  homeTargetDroneId?: string | null;
  landTargetDroneId?: string | null;
  selection: SceneSelection | null;
  setSelection: Dispatch<SetStateAction<SceneSelection | null>>;
  pending: PendingMissionPoint[];
  pendingShape: PendingMissionShape;
  setPendingShape: Dispatch<SetStateAction<PendingMissionShape>>;
  drawingAltM: number;
  draftCursor: EnuPoint | null;
  draftAreaSettings: DraftAreaSettings;
  draftAvoidSettings: DraftAvoidSettings;
  setPending: Dispatch<SetStateAction<PendingMissionPoint[]>>;
  setDraftCursor: Dispatch<SetStateAction<EnuPoint | null>>;
  setCloseDraftAtStart: Dispatch<SetStateAction<boolean>>;
  finishPendingRef: MutableRefObject<FinishPending>;
  commit: (next: StudioMission, label?: string) => void;
  say: (message: string) => void;
  dispatchDocument: Dispatch<StudioMissionDocumentAction>;
  panelPreviewBaseRef: MutableRefObject<StudioMission | null>;
  missionWorldOptions: MissionWorldOption[];
  selectableMissionWorlds: WorkspaceWorldRecord[];
  setWorldPickerOpen: Dispatch<SetStateAction<boolean>>;
}

export interface ApplyWorldSelectionOptions {
  worldType: "2D" | "3D";
  worldId?: string;
  resetGeometry: boolean;
  world2D?: {
    origin: GeoOrigin;
    terrainLayer?: MissionTerrainLayer;
    mapSceneLayer?: MissionMapSceneLayer;
  };
}

export function useMissionCommands({
  mission,
  stage,
  tool,
  setTool,
  homeTargetDroneId = null,
  landTargetDroneId = null,
  selection,
  setSelection,
  pending,
  pendingShape,
  setPendingShape,
  drawingAltM,
  draftCursor,
  draftAreaSettings,
  draftAvoidSettings,
  setPending,
  setDraftCursor,
  setCloseDraftAtStart,
  finishPendingRef,
  commit,
  say,
  dispatchDocument,
  panelPreviewBaseRef,
  missionWorldOptions,
  selectableMissionWorlds,
  setWorldPickerOpen,
}: UseMissionCommandsArgs) {
  const worldHomeSyncRequestRef = useRef(0);
  const cancelPendingWorldHomeSync = useCallback(() => {
    worldHomeSyncRequestRef.current += 1;
  }, []);
  const detourNote = useCallback((out: StudioMission): string => {
    const count = countDetours(out);
    return count > 0 ? ` Includes ${count} generated avoid-detour waypoint${count === 1 ? "" : "s"}.` : "";
  }, []);

  const panelEdits = useMissionPanelEdits({
    mission,
    selection,
    setSelection,
    commit,
    dispatchDocument,
    panelPreviewBaseRef,
    say,
  });
  const { updateMissionFromPanel, previewMissionFromPanel, commitPanelPreview, cancelPanelPreview } = panelEdits;
  const waypointCommands = useMissionWaypointCommands({
    mission,
    setSelection,
    commit,
    say,
    detourNote,
  });
  const {
    addWaypointAt,
    insertWaypointAt,
    removeWaypointById,
    onWaypointAltitudeChange,
    onWaypointPositionChange,
    onMoveWaypoint,
    onReorderWaypoint,
    onMoveAction,
    onDeleteAction,
    onAddWaypointToRoute,
    onDeleteRoute,
    onInsertActionAt,
  } = waypointCommands;
  const drawingCommands = useMissionDrawingCommands({
    mission,
    stage,
    tool,
    setTool,
    homeTargetDroneId,
    landTargetDroneId,
    drawingAltM,
    pending,
    pendingShape,
    selection,
    draftCursor,
    draftAreaSettings,
    draftAvoidSettings,
    setPending,
    setDraftCursor,
    setCloseDraftAtStart,
    setSelection,
    finishPendingRef,
    cancelPendingWorldHomeSync,
    commit,
    say,
    detourNote,
  });
  const { onScenePoint, onAvoidHeightChange, onClearDroneLand, finishPending, closePendingShape } = drawingCommands;

  const deleteSelection = useCallback(() => {
    if (!selection) return;
    if (selection.kind === "waypoint") {
      removeWaypointById(selection.id);
      return;
    }
    if (selection.kind === "spawn") {
      say("Spawn point is required and cannot be deleted.");
      return;
    }
    if (selection.kind === "area") {
      commit(
        recomputeGeneratedMission(
          {
            ...mission,
            areas: mission.areas.filter((a) => a.id !== selection.id),
            sequenceOrder: removeMissionSequenceItem(mission, {
              type: "area",
              id: selection.id,
            }),
            waypoints: mission.waypoints.filter((wp) => wp.generatedByArea !== selection.id),
          },
          mission,
          { cameraProfileForArea: (area) => resolveMissionBlockCameraProfile(mission, area.assignedDroneId) },
        ),
        "Area and generated scan waypoints deleted. Avoid detours recomputed.",
      );
      return;
    }
    const out = refreshAvoidDetours(
      {
        ...mission,
        avoids: mission.avoids.filter((a) => a.id !== selection.id),
      },
      mission,
    );
    commit(out, "Avoid zone deleted. Obsolete detours removed.");
  }, [commit, mission, removeWaypointById, selection, say]);

  const onSelectVehicle = useCallback(
    (droneId: string, label: string, airframe?: string) => {
      if (droneId.startsWith("legacy:")) return;
      const next = selectMissionPrimaryDrone(mission, {
        profileId: droneId,
        name: label,
        airframe: airframe ?? "Unknown airframe",
      });
      if (next === mission) return;
      updateMissionFromPanel(next, `${label} is now the primary drone. Compatibility checks updated.`);
    },
    [mission, updateMissionFromPanel],
  );

  const onSelectWorld = useCallback(
    async (worldId: string, forceHomeSync = false) => {
      const selected = missionWorldOptions.find((world) => world.id === worldId);
      if (!selected) return;
      const selectedRecord = selectableMissionWorlds.find((world) => world.id === worldId);
      const nextWorldId =
        selected.status === "Legacy" ? (mission.worldId === selected.id ? mission.worldId : undefined) : selected.id;
      const worldChanged = selected.name !== mission.world || nextWorldId !== mission.worldId;
      const selectedRevision = selectedRecord ? worldRevisionFor(selectedRecord).revision : undefined;
      const refreshLinkedHome =
        selectedRecord &&
        mission.worldHome?.worldId === selectedRecord.id &&
        mission.worldHome.revision !== selectedRevision;
      if (!worldChanged && !forceHomeSync && !refreshLinkedHome) return;
      setWorldPickerOpen(false);
      const request = ++worldHomeSyncRequestRef.current;
      const nextBase = { ...mission, world: selected.name, worldId: nextWorldId, worldHome: undefined };
      if (selectedRecord && nextWorldId) {
        try {
          const aligned = await missionWithWorldHome(nextBase, selectedRecord);
          if (request !== worldHomeSyncRequestRef.current) return;
          updateMissionFromPanel(
            aligned,
            `World set to ${selected.name}; Mission Home aligned to its calibrated Take off point.`,
          );
          return;
        } catch {
          if (request !== worldHomeSyncRequestRef.current) return;
          updateMissionFromPanel(nextBase, `World set to ${selected.name}. Mission Home stayed in place.`);
          return;
        }
      }
      updateMissionFromPanel(nextBase, `World set to ${selected.name}.`);
    },
    [mission, missionWorldOptions, selectableMissionWorlds, setWorldPickerOpen, updateMissionFromPanel],
  );

  const onSelectImportedWorld = useCallback(
    async (world: WorkspaceWorldRecord) => {
      const request = ++worldHomeSyncRequestRef.current;
      setWorldPickerOpen(false);
      try {
        const aligned = await missionWithWorldHome(
          { ...mission, worldType: "3D", world: world.name, worldId: world.id, worldHome: undefined },
          world,
        );
        if (request !== worldHomeSyncRequestRef.current) return;
        const nextMission = recomputeGeneratedMission(aligned, mission, {
          cameraProfileForArea: (area) => resolveMissionBlockCameraProfile(aligned, area.assignedDroneId),
        });
        updateMissionFromPanel(
          nextMission,
          `World set to ${world.name}; Mission Home aligned to its calibrated Take off point.`,
        );
      } catch {
        if (request !== worldHomeSyncRequestRef.current) return;
        updateMissionFromPanel(
          { ...mission, worldType: "3D", world: world.name, worldId: world.id, worldHome: undefined },
          `World set to ${world.name}. Mission Home stayed in place.`,
        );
      }
    },
    [mission, setWorldPickerOpen, updateMissionFromPanel],
  );

  const onApplyWorldSelection = useCallback(
    async ({ worldType, worldId, resetGeometry, world2D }: ApplyWorldSelectionOptions) => {
      const selectedRecord =
        worldType === "3D"
          ? (selectableMissionWorlds.find((world) => world.id === worldId) ?? selectableMissionWorlds[0])
          : undefined;
      const nextWorld = selectedRecord?.name ?? (worldType === "2D" ? WORLDS[0] : mission.world);
      const base = {
        ...(resetGeometry ? clearMissionGeometry(mission) : mission),
        worldType,
        world: nextWorld,
        worldId: selectedRecord?.id,
        worldHome: undefined,
        ...(worldType === "2D" && world2D
          ? {
              origin: world2D.origin,
              terrainLayer: world2D.terrainLayer,
              mapSceneLayer: world2D.mapSceneLayer,
            }
          : {}),
        ...(worldType === "3D" ? { terrainLayer: undefined, mapSceneLayer: undefined } : {}),
      };
      const request = ++worldHomeSyncRequestRef.current;
      let nextMission: StudioMission = base;
      if (selectedRecord) {
        try {
          nextMission = await missionWithWorldHome(base, selectedRecord);
        } catch {
          nextMission = base;
        }
      }
      if (request !== worldHomeSyncRequestRef.current) return;
      const stalePlacedCount = resetGeometry ? 0 : nextMission.avoids.filter((zone) => zone.placement).length;
      commit(
        nextMission,
        `Mission mode set to ${worldType}${selectedRecord ? `; Home aligned to ${selectedRecord.name}` : ""}.${
          stalePlacedCount > 0
            ? ` ${stalePlacedCount} placed zone${stalePlacedCount === 1 ? "" : "s"} kept as stale; redraw or delete them on the new world.`
            : ""
        }`,
      );
      setWorldPickerOpen(false);
    },
    [commit, mission, selectableMissionWorlds, setWorldPickerOpen],
  );
  const onSelectWorldType = useCallback(
    (worldType: "2D" | "3D") => void onApplyWorldSelection({ worldType, resetGeometry: false }),
    [onApplyWorldSelection],
  );

  const onAddZone = useCallback(
    (kind: "area" | "avoid") => {
      setPending([]);
      setPendingShape("polygon");
      setDraftCursor(null);
      setCloseDraftAtStart(false);
      setSelection(null);
      setTool(kind);
      say(
        `${kind === "area" ? "Area" : kind === "avoid" ? "Exclusion zone" : kind === "inclusion" ? "Inclusion zone" : "No landing zone"} drawing started. Click the scene to place polygon points.`,
      );
    },
    [say],
  );

  const onDeleteWaypoint = useCallback(
    (id: string) => {
      const waypoint = mission.waypoints.find((item) => item.id === id);
      if (!waypoint) return;
      if (!waypoint.generatedByArea && !waypoint.generatedByAvoid) setSelection({ kind: "waypoint", id });
      removeWaypointById(id);
    },
    [mission.waypoints, removeWaypointById, setSelection],
  );

  const onDeleteZone = useCallback(
    (kind: "area" | "avoid", id: string) => {
      if (kind === "area") {
        commit(
          recomputeGeneratedMission(
            {
              ...mission,
              areas: mission.areas.filter((area) => area.id !== id),
              sequenceOrder: removeMissionSequenceItem(mission, {
                type: "area",
                id,
              }),
              waypoints: mission.waypoints.filter((waypoint) => waypoint.generatedByArea !== id),
            },
            mission,
            { cameraProfileForArea: (area) => resolveMissionBlockCameraProfile(mission, area.assignedDroneId) },
          ),
          "Area and generated scan waypoints deleted. Avoid detours recomputed.",
        );
      } else {
        commit(
          refreshAvoidDetours(
            {
              ...mission,
              avoids: mission.avoids.filter((zone) => zone.id !== id),
            },
            mission,
          ),
          "Avoid zone deleted. Obsolete detours removed.",
        );
      }
    },
    [commit, mission],
  );

  const onRenameZone = useCallback(
    (kind: "area" | "avoid", id: string, label: string) => {
      if (kind === "area")
        commit({
          ...mission,
          areas: mission.areas.map((area) => (area.id === id ? { ...area, label } : area)),
        });
      else
        commit({
          ...mission,
          avoids: mission.avoids.map((zone) => (zone.id === id ? { ...zone, label } : zone)),
        });
    },
    [commit, mission],
  );

  return {
    detourNote,
    addWaypointAt,
    onScenePoint,
    insertWaypointAt,
    removeWaypointById,
    onWaypointAltitudeChange,
    onWaypointPositionChange,
    updateMissionFromPanel,
    previewMissionFromPanel,
    commitPanelPreview,
    cancelPanelPreview,
    onAvoidHeightChange,
    onClearDroneLand,
    finishPending,
    closePendingShape,
    deleteSelection,
    onMoveWaypoint,
    onReorderWaypoint,
    onMoveAction,
    onSelectVehicle,
    onSelectWorld,
    onSelectImportedWorld,
    onSelectWorldType,
    onApplyWorldSelection,
    onDeleteAction,
    onAddWaypointToRoute,
    onDeleteRoute,
    onInsertActionAt,
    onAddZone,
    onDeleteWaypoint,
    onDeleteZone,
    onRenameZone,
  };
}

export type StudioCommandsModel = ReturnType<typeof useMissionCommands>;
