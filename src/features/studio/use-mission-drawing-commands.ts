import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import {
  appendMissionSequenceItem,
  circleFootprint,
  DEFAULT_AREA_RECON_FLIGHT_SETTINGS,
  generateAreaScan,
  isZoneTool,
  isValidRing,
  clearMissionDroneLand,
  renumber,
  setMissionDroneHome,
  setMissionDroneLand,
  uid,
  type EnuPoint,
  type MissionArea,
  type SceneSelection,
  type SceneTool,
  type StudioMission,
  zoneKindForTool,
  findTakeoffExclusionConflict,
  findNoLandingConflict,
} from "@/domain/mission-model";
import { getMissionRoutes } from "@/domain/mission-model";
import { readMissionDesignPreferences } from "@/shared/mission-design-preferences";
import { distanceToDisplay, distanceUnit, formatDistance, formatMeasurementText } from "@/shared/measurement-units";
import { recomputeGeneratedMission, refreshAvoidDetours } from "@/domain/mission-generation";
import { resolveMissionBlockCameraProfile } from "@/shared/drone-camera";
import type {
  DraftAreaSettings,
  DraftAvoidSettings,
  FinishPending,
  PendingMissionPoint,
  PendingMissionShape,
} from "./use-drawing-session";

interface UseMissionDrawingCommandsArgs {
  mission: StudioMission;
  stage: "design" | "simulation";
  tool: SceneTool;
  setTool: Dispatch<SetStateAction<SceneTool>>;
  homeTargetDroneId?: string | null;
  landTargetDroneId?: string | null;
  drawingAltM: number;
  pending: PendingMissionPoint[];
  pendingShape: PendingMissionShape;
  selection: SceneSelection | null;
  draftCursor: EnuPoint | null;
  draftAreaSettings: DraftAreaSettings;
  draftAvoidSettings: DraftAvoidSettings;
  setPending: Dispatch<SetStateAction<PendingMissionPoint[]>>;
  setDraftCursor: Dispatch<SetStateAction<EnuPoint | null>>;
  setCloseDraftAtStart: Dispatch<SetStateAction<boolean>>;
  setSelection: Dispatch<SetStateAction<SceneSelection | null>>;
  finishPendingRef: MutableRefObject<FinishPending>;
  cancelPendingWorldHomeSync: () => void;
  commit: (next: StudioMission, label?: string) => void;
  say: (message: string) => void;
  detourNote: (mission: StudioMission) => string;
}

export function useMissionDrawingCommands({
  mission,
  stage,
  tool,
  setTool,
  homeTargetDroneId = null,
  landTargetDroneId = null,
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
}: UseMissionDrawingCommandsArgs) {
  const onScenePoint = useCallback(
    (p: EnuPoint & { z?: number }) => {
      if (stage !== "design") return;
      if (tool === "home") {
        // Keep centimeter precision so the Take-off pin tip stays locked to the picked 3D mesh point.
        const x = Math.round(p.x * 100) / 100;
        const y = Math.round(p.y * 100) / 100;
        const drones = mission.drones ?? [];
        const targetDrone = (homeTargetDroneId && drones.find((drone) => drone.id === homeTargetDroneId)) || drones[0];
        const isPrimary = !targetDrone || targetDrone.id === drones[0]?.id;
        if (isPrimary) cancelPendingWorldHomeSync();
        const nextMission = setMissionDroneHome(mission, targetDrone?.id, { x, y }, p.z);
        const takeoffConflict = findTakeoffExclusionConflict(nextMission);
        if (takeoffConflict) {
          say(`Take-off is inside Exclusion zone “${takeoffConflict.zone.label}”. Move the point or resize the zone.`);
          return;
        }
        const noLandingConflict = findNoLandingConflict(nextMission);
        if (noLandingConflict) {
          say(
            `Take-off is inside No landing zone “${noLandingConflict.zone.label}”. Move the point or resize the zone.`,
          );
          return;
        }
        const unitSystem = readMissionDesignPreferences().unitSystem;
        const coords = `${distanceToDisplay(x, unitSystem).toFixed(1)}, ${distanceToDisplay(y, unitSystem).toFixed(1)} ${distanceUnit(unitSystem)}`;
        commit(
          nextMission,
          drones.length > 1 && targetDrone
            ? `${targetDrone.name} Take-off point set at ${coords}.`
            : `Take-off point set at ${coords}.`,
        );
        setSelection(null);
        if (drones.length <= 1) setTool("select");
        return;
      }
      if (tool === "land") {
        // Keep centimeter precision so the Land pin tip stays locked to the picked 3D mesh point.
        const x = Math.round(p.x * 100) / 100;
        const y = Math.round(p.y * 100) / 100;
        const drones = mission.drones ?? [];
        const targetDrone = (landTargetDroneId && drones.find((drone) => drone.id === landTargetDroneId)) || drones[0];
        const nextMission = setMissionDroneLand(mission, targetDrone?.id, { x, y }, p.z);
        if (findNoLandingConflict(nextMission)) {
          say(
            `Land is inside No landing zone “${findNoLandingConflict(nextMission)?.zone.label ?? "No landing zone"}”. Move the point or resize the zone.`,
          );
          return;
        }
        const unitSystem = readMissionDesignPreferences().unitSystem;
        const coords = `${distanceToDisplay(x, unitSystem).toFixed(1)}, ${distanceToDisplay(y, unitSystem).toFixed(1)} ${distanceUnit(unitSystem)}`;
        commit(
          nextMission,
          drones.length > 1 && targetDrone
            ? `${targetDrone.name} Land point set at ${coords}.`
            : `Land point set at ${coords}.`,
        );
        setSelection(null);
        if (drones.length <= 1) setTool("select");
        return;
      }
      if (tool === "route") {
        const clickZ = Math.round(Math.max(drawingAltM, mission.takeoffAltM) * 10) / 10;
        setPending((prev) => [
          ...prev,
          {
            x: Math.round(p.x * 10) / 10,
            y: Math.round(p.y * 10) / 10,
            z: clickZ,
          },
        ]);
      } else if (tool === "area" || isZoneTool(tool)) {
        const point = {
          x: Math.round(p.x * 10) / 10,
          y: Math.round(p.y * 10) / 10,
          ...(tool === "noLanding" && typeof p.z === "number" ? { z: p.z } : {}),
        };
        if (pendingShape === "cylinder") {
          if (pending.length === 0) {
            setPending([point]);
            setDraftCursor(null);
            return;
          }
          const center = pending[0];
          if (!center) return;
          const radiusM = Math.hypot(point.x - center.x, point.y - center.y);
          if (radiusM < 0.5) {
            say(
              formatMeasurementText(
                "Move farther from the center to set a cylinder radius of at least 0.5 m.",
                readMissionDesignPreferences().unitSystem,
              ),
            );
            return;
          }
          finishPendingRef.current(circleFootprint(center, radiusM), "cylinder", center, radiusM);
          return;
        }
        setPending((prev) => [...prev, point]);
      }
    },
    [
      cancelPendingWorldHomeSync,
      commit,
      drawingAltM,
      homeTargetDroneId,
      landTargetDroneId,
      mission,
      pending,
      pendingShape,
      say,
      setCloseDraftAtStart,
      setDraftCursor,
      setPending,
      setSelection,
      setTool,
      stage,
      tool,
    ],
  );

  const onAvoidHeightChange = useCallback(
    (id: string, heightM: number) => {
      const clamped = Math.max(0, Number.isFinite(heightM) ? heightM : 0);
      const next = {
        ...mission,
        avoids: mission.avoids.map((zone) =>
          zone.id === id ? { ...zone, heightM: Math.round(clamped * 10) / 10 } : zone,
        ),
      };
      const keepSelection = selection;
      const out = refreshAvoidDetours(next, mission);
      commit(
        out,
        `Zone height set to ${formatDistance(clamped, readMissionDesignPreferences().unitSystem)}.${detourNote(out)}`,
      );
      if (keepSelection) setSelection(keepSelection);
      else setSelection({ kind: "avoid", id });
    },
    [commit, detourNote, mission, selection],
  );

  const finishPending = useCallback(
    (
      overridePoints?: (EnuPoint & { z?: number })[],
      overrideShape?: "polygon" | "cylinder",
      circleCenter?: EnuPoint,
      circleRadiusM?: number,
    ) => {
      const points = overridePoints ?? pending;
      const shape = overrideShape ?? pendingShape;
      if (tool === "route") {
        if (points.length < 2) {
          say("Route needs at least 2 waypoints. Add another point or cancel.");
          return;
        }
        const routes = getMissionRoutes(mission);
        const routeId = uid("route");
        const routeLabel = `Route ${routes.length + 1}`;
        const added = points.map((p) => ({
          id: uid("wp"),
          seq: 0,
          x: p.x,
          y: p.y,
          z: p.z ?? Math.round(Math.max(drawingAltM, mission.takeoffAltM) * 10) / 10,
          actions: [],
          routeId,
        }));
        const out = recomputeGeneratedMission(
          {
            ...mission,
            routes: [
              ...(mission.routes ?? routes),
              {
                id: routeId,
                label: routeLabel,
                targetSpeedMS: mission.targetSpeedMS,
              },
            ],
            sequenceOrder: appendMissionSequenceItem(mission, {
              type: "route",
              id: routeId,
            }),
            waypoints: renumber([...mission.waypoints, ...added]),
          },
          mission,
          {
            cameraProfileForArea: (area) => resolveMissionBlockCameraProfile(mission, area.assignedDroneId),
          },
        );
        commit(out, `${routeLabel} committed: ${added.length} waypoints.${detourNote(out)}`);
        const firstAdded = added[0];
        if (firstAdded) setSelection({ kind: "waypoint", id: firstAdded.id });
        setPending([]);
        setDraftCursor(null);
        setCloseDraftAtStart(false);
        setTool("select");
        return;
      }
      if (tool === "area" || isZoneTool(tool)) {
        const zoneKind = tool === "area" ? null : zoneKindForTool(tool);
        const zoneLabel =
          zoneKind === "exclusion" ? "Exclusion zone" : zoneKind === "inclusion" ? "Inclusion zone" : "No landing zone";
        if (points.length < 3) {
          say(`${tool === "area" ? "Area" : zoneLabel} needs at least 3 points — keep clicking the scene.`);
          return;
        }
        const label =
          tool === "area" ? `Area ${mission.areas.length + 1}` : `${zoneLabel} ${mission.avoids.length + 1}`;
        if (!isValidRing(points)) {
          say(
            `${tool === "area" ? "Area" : zoneLabel} outline crosses itself or has zero area. Adjust points and try again.`,
          );
          return;
        }
        if (tool === "area") {
          const baseAltM = Math.round(Math.max(0, drawingAltM) * 10) / 10;
          const area: MissionArea = {
            id: uid("area"),
            label,
            points,
            shape,
            center: circleCenter,
            radiusM: circleRadiusM,
            ...draftAreaSettings,
            ...(mission.worldType === "2D"
              ? {
                  reconnaissance: { ...DEFAULT_AREA_RECON_FLIGHT_SETTINGS },
                }
              : {}),
            baseAltM,
          };
          const cameraProfile = resolveMissionBlockCameraProfile(mission, area.assignedDroneId);
          area.scanLines = generateAreaScan(area, cameraProfile);
          if (area.scanLines.length === 0) {
            say("Area created no scan lanes. Make area larger or reduce spacing/padding.");
            return;
          }
          const next = recomputeGeneratedMission(
            {
              ...mission,
              areas: [...mission.areas, area],
              sequenceOrder: appendMissionSequenceItem(mission, {
                type: "area",
                id: area.id,
              }),
            },
            mission,
            {
              cameraProfileForArea: (candidateArea) =>
                resolveMissionBlockCameraProfile(mission, candidateArea.assignedDroneId),
            },
          );
          commit(next, `${label} committed with ${area.scanLines.length} scan lanes.${detourNote(next)}`);
          setSelection({ kind: "area", id: area.id });
        } else {
          const zone = {
            id: uid("avoid"),
            label,
            ...(zoneKind ? { zoneKind } : {}),
            points,
            shape: zoneKind === "exclusion" || zoneKind === "inclusion" ? shape : ("polygon" as const),
            ...(zoneKind === "exclusion" || zoneKind === "inclusion"
              ? { center: circleCenter, radiusM: circleRadiusM, ...draftAvoidSettings }
              : {}),
            ...(zoneKind === "inclusion" ? { heightM: draftAvoidSettings.heightM } : {}),
            baseAltM: zoneKind === "exclusion" ? Math.round(Math.max(0, drawingAltM) * 10) / 10 : 0,
          };
          const takeoffConflict = zoneKind === "exclusion" ? findTakeoffExclusionConflict(mission, [zone]) : null;
          if (takeoffConflict) {
            say(`Take-off is inside Exclusion zone “${takeoffConflict.zone.label}”. Move the zone or take-off point.`);
            return;
          }
          if (zoneKind === "noLanding") {
            const conflict = findNoLandingConflict({ ...mission, avoids: [...mission.avoids, zone] }, [zone]);
            if (conflict) {
              say(
                `A take-off or Land point conflicts with No landing zone “${conflict.zone.label}”. Move the zone or point.`,
              );
              return;
            }
          }
          const next = refreshAvoidDetours({ ...mission, avoids: [...mission.avoids, zone] }, mission);
          commit(
            next,
            zoneKind === "exclusion"
              ? formatMeasurementText(
                  `${label} added as a 15 m prism with 2 m clearance.${detourNote(next)}`,
                  readMissionDesignPreferences().unitSystem,
                )
              : `${label} added.`,
          );
          setSelection({ kind: "avoid", id: zone.id });
        }
        setPending([]);
        setDraftCursor(null);
        setCloseDraftAtStart(false);
        setTool("select");
        return;
      }
      setTool("select");
      setPending([]);
    },
    [commit, detourNote, draftAreaSettings, draftAvoidSettings, drawingAltM, mission, pending, pendingShape, tool, say],
  );

  finishPendingRef.current = finishPending;

  const closePendingShape = useCallback(() => {
    if ((tool === "area" || tool === "avoid" || tool === "inclusion") && pendingShape === "cylinder") {
      const center = pending[0];
      if (!center || !draftCursor) return;
      const radiusM = Math.hypot(draftCursor.x - center.x, draftCursor.y - center.y);
      if (radiusM < 0.5) return;
      finishPending(circleFootprint(center, radiusM), "cylinder", center, radiusM);
      return;
    }
    finishPending();
  }, [draftCursor, finishPending, pending, pendingShape, tool]);
  const onClearDroneLand = useCallback(
    (droneId: string) => {
      const targetDrone = mission.drones?.find((drone) => drone.id === droneId);
      const nextMission = clearMissionDroneLand(mission, droneId);
      if (nextMission === mission) return;
      commit(
        nextMission,
        targetDrone
          ? `${targetDrone.name} will return to its Take-off point.`
          : "Land point cleared — returning to Take-off.",
      );
    },
    [commit, mission],
  );

  return {
    onScenePoint,
    onAvoidHeightChange,
    onClearDroneLand,
    finishPending,
    closePendingShape,
  };
}
