import type { Viewer } from "cesium";
import type { StudioMission } from "@/domain/mission-model";
import { MISSION_DRONE_COLOR_HEX } from "@/domain/mission-model";
import { getMissionRouteWaypoints, getMissionRoutes, missionOrigin } from "@/domain/mission-model";
import { computeCameraBeamTanHalfFov } from "@/domain/drone-camera";
import { samplePlan, type SimDronePlan, type SimPlan } from "@/features/simulation/simulation";
import type { PreviewDronePose } from "@/features/simulation/mission-preview-model";
import { resolveFirstCaptureGimbalAngles } from "./resolve-capture-gimbal-angles";
import { resolveDroneCameraProfile } from "@/shared/drone-camera";
import { MOCK_FOOTPRINT_RENDER_LIFT_M, droneMarkerImage, enuToLngLat } from "./mission-scene-helpers";
import { missionRenderedHeightForSample } from "./mission-leg-elevation";
import { missionGroundElevation, missionWaypointGroundElevation } from "./mission-ground-elevation";
import { projectTerrainFootprintLoop, resolveCameraRaysEnu } from "./beam-frustum-clipper";
import { removeSceneEntitiesInLayer } from "./scene-entity-ownership";
import { loadMissionDroneModel, type MissionDroneModelState } from "./mission-drone-model";
import type { MissionDroneVisualSpec } from "./mission-scene-types";

type CesiumNS = typeof import("cesium");
type MutableRef<T> = { current: T };

interface SceneEntityFrameLoopArgs {
  viewer: Viewer;
  Cesium: CesiumNS;
  planRef: MutableRef<SimPlan | null>;
  settleRef: MutableRef<number>;
  previewCaptureRef: MutableRef<string | null>;
  missionRef: MutableRef<StudioMission>;
  renderedPreviewCaptureRef: MutableRef<string | null>;
  renderedPreviewMissionRef: MutableRef<StudioMission | null>;
  previewPositionRef: MutableRef<{ x: number; y: number; z: number } | null>;
  previewFleetPositionsRef?: MutableRef<PreviewDronePose[]>;
  followDroneIdRef?: MutableRef<string | null>;
  fleetDroneVisualsRef?: MutableRef<Record<string, MissionDroneVisualSpec> | undefined>;
  simActiveRef: MutableRef<boolean>;
  simulationRunningRef: MutableRef<boolean>;
  reducedRef: MutableRef<boolean>;
  clockRef: MutableRef<number>;
  onSimulationPose: (position: import("cesium").Cartesian3, heading: number) => void;
  getDroneModel: () => {
    setPose: (position: import("cesium").Cartesian3, heading: number, visible: boolean) => void;
    setPropellersRunning: (running: boolean, simulationTimeSeconds: number, holdPosition: boolean) => void;
  } | null;
  getDroneModelState: () => MissionDroneModelState;
}

/** Runs the existing scene-owned preview and vehicle entity updates per frame. */
export function installSceneEntityFrameLoop(args: SceneEntityFrameLoopArgs): () => void {
  const {
    viewer,
    Cesium,
    planRef,
    settleRef,
    previewCaptureRef,
    missionRef,
    renderedPreviewCaptureRef,
    renderedPreviewMissionRef,
    previewPositionRef,
    previewFleetPositionsRef,
    followDroneIdRef,
    fleetDroneVisualsRef,
    simActiveRef,
    simulationRunningRef,
    reducedRef,
    clockRef,
    onSimulationPose,
    getDroneModel,
    getDroneModelState,
  } = args;
  let raf = 0;
  let droneModelState = getDroneModelState();
  let droneModel = getDroneModel();
  let lastDroneModel = droneModel;
  let lastVehiclePosition: { x: number; y: number; z: number } | null = null;
  let lastVehicleCartesian: import("cesium").Cartesian3 | null = null;
  let lastVehicleHeading: number | null = null;
  let lastVehicleVisible = false;
  let lastDroneModelState: MissionDroneModelState = droneModelState;
  const fleetMarkerIds = new Set<string>();
  const fleetDroneModels = new Map<
    string,
    {
      visualKey: string;
      model: ReturnType<typeof loadMissionDroneModel> | null;
      state: MissionDroneModelState;
      lastCartesian: import("cesium").Cartesian3 | null;
      lastHeading: number | null;
      lastVisible: boolean;
    }
  >();
  const fleetDroneMarkerImages = new Map<string, string>();
  const needsContinuousFrames = () =>
    simActiveRef.current ||
    simulationRunningRef.current ||
    getDroneModelState() === "loading" ||
    [...fleetDroneModels.values()].some((entry) => entry.state === "loading") ||
    settleRef.current > 0;
  const scheduleTick = () => (raf ? undefined : (raf = requestAnimationFrame(tick)));
  const tick = () => {
    raf = 0;
    if (viewer.isDestroyed()) return;
    if (needsContinuousFrames()) scheduleTick();
    droneModel = getDroneModel();
    droneModelState = getDroneModelState();
    if (droneModel !== lastDroneModel) {
      lastDroneModel = droneModel;
      lastVehicleVisible = false;
    }
    const simulationRunning = simulationRunningRef.current;
    const holdRotorPosition = simActiveRef.current;
    droneModel?.setPropellersRunning(simulationRunning, clockRef.current, holdRotorPosition);
    fleetDroneModels.forEach((entry) => {
      entry.model?.setPropellersRunning(simulationRunning, clockRef.current, holdRotorPosition);
    });
    const p = planRef.current;
    const activeMission = missionRef.current;
    const activeOrigin = missionOrigin(activeMission);
    const toWorldCartesian = (
      point: { x: number; y: number; z: number },
      activePlan?: SimDronePlan | SimPlan | null,
      simTime = 0,
    ) => {
      const geo = enuToLngLat(point.x, point.y, activeOrigin);
      const heightM = missionRenderedHeightForSample(
        viewer,
        Cesium,
        activeMission,
        activeOrigin,
        activePlan,
        simTime,
        point,
      );
      return Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, heightM);
    };
    const previewFleetPoses = !simActiveRef.current ? (previewFleetPositionsRef?.current ?? []) : [];
    const fleetMarkers: Array<PreviewDronePose & { plan?: SimDronePlan; simTime?: number }> = simActiveRef.current
      ? (p?.dronePlans ?? []).slice(1).map((dronePlan) => {
          const t = Math.min(clockRef.current, dronePlan.duration);
          const sample = samplePlan(dronePlan, t);
          return {
            droneId: dronePlan.droneId,
            droneName: dronePlan.droneName,
            colorToken: dronePlan.colorToken as PreviewDronePose["colorToken"],
            position: sample.pos,
            heading: (sample.yawDeg * Math.PI) / 180,
            plan: dronePlan,
            simTime: t,
          };
        })
      : previewFleetPoses.slice(1);
    const nextFleetMarkerIds = new Set<string>();
    const activeFleetDroneIds = new Set<string>();
    const targetFollowDroneId = followDroneIdRef?.current ?? null;
    const followedSecondary: { pose: { cartesian: import("cesium").Cartesian3; heading: number } | null } = {
      pose: null,
    };
    fleetMarkers.forEach((fleetDrone) => {
      activeFleetDroneIds.add(fleetDrone.droneId);
      const markerId = `ms-fleet-drone-${fleetDrone.droneId}`;
      nextFleetMarkerIds.add(markerId);
      const cartesian = toWorldCartesian(
        { ...fleetDrone.position, z: Math.max(fleetDrone.position.z, 0.3) },
        fleetDrone.plan,
        fleetDrone.simTime ?? 0,
      );
      if (simActiveRef.current && targetFollowDroneId && fleetDrone.droneId === targetFollowDroneId) {
        followedSecondary.pose = { cartesian, heading: fleetDrone.heading };
      }
      const hex = MISSION_DRONE_COLOR_HEX[fleetDrone.colorToken as keyof typeof MISSION_DRONE_COLOR_HEX] ?? "#4285f4";
      const color = Cesium.Color.fromCssColorString(hex);
      const fleetVisual = fleetDroneVisualsRef?.current?.[fleetDrone.droneId];
      const fleetVisualKey = fleetVisual?.key ?? "fpv";
      let droneModelEntry = fleetDroneModels.get(fleetDrone.droneId);
      if (!droneModelEntry || droneModelEntry.visualKey !== fleetVisualKey) {
        droneModelEntry?.model?.destroy();
        const entry: {
          visualKey: string;
          state: MissionDroneModelState;
          model: ReturnType<typeof loadMissionDroneModel> | null;
          lastCartesian: import("cesium").Cartesian3 | null;
          lastHeading: number | null;
          lastVisible: boolean;
        } = {
          visualKey: fleetVisualKey,
          state: "loading",
          model: null,
          lastCartesian: null,
          lastHeading: null,
          lastVisible: false,
        };
        // Register entry before calling loadMissionDroneModel because onState("loading") fires synchronously.
        fleetDroneModels.set(fleetDrone.droneId, entry);
        entry.model = loadMissionDroneModel({
          viewer,
          Cesium,
          visual: fleetVisual,
          onState: (nextState) => {
            entry.state = nextState;
          },
        });
        scheduleTick();
        droneModelEntry = entry;
      }
      const modelVisible = droneModelEntry.state === "ready";
      const modelMoved =
        !droneModelEntry.lastCartesian || Cesium.Cartesian3.distance(cartesian, droneModelEntry.lastCartesian) > 0.01;
      const modelTurned =
        droneModelEntry.lastHeading === null || Math.abs(fleetDrone.heading - droneModelEntry.lastHeading) > 0.001;
      if (modelMoved || modelTurned || modelVisible !== droneModelEntry.lastVisible) {
        droneModelEntry.model?.setPose(cartesian, fleetDrone.heading, modelVisible);
        droneModelEntry.lastCartesian = Cesium.Cartesian3.clone(cartesian);
        droneModelEntry.lastHeading = fleetDrone.heading;
        droneModelEntry.lastVisible = modelVisible;
      }
      const fallbackVisible = !modelVisible;
      let markerImage = fleetDroneMarkerImages.get(hex);
      if (!markerImage) {
        markerImage = droneMarkerImage(hex);
        fleetDroneMarkerImages.set(hex, markerImage);
      }
      let marker = viewer.entities.getById(markerId);
      if (!marker) {
        marker = viewer.entities.add({
          id: markerId,
          position: cartesian,
          billboard: {
            image: markerImage,
            width: 38,
            height: 38,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            show: fallbackVisible,
          },
          label: {
            text: fleetDrone.droneName,
            font: "700 12px sans-serif",
            fillColor: Cesium.Color.WHITE,
            showBackground: true,
            backgroundColor: color.withAlpha(0.9),
            backgroundPadding: new Cesium.Cartesian2(6, 4),
            pixelOffset: new Cesium.Cartesian2(0, -28),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
      } else {
        const positionProperty = marker.position as unknown as {
          setValue?: (value: import("cesium").Cartesian3) => void;
        };
        if (positionProperty && typeof positionProperty.setValue === "function") positionProperty.setValue(cartesian);
        else marker.position = new Cesium.ConstantPositionProperty(cartesian);
        if (marker.billboard) {
          const currentFallbackVisible = marker.billboard.show?.getValue(viewer.clock.currentTime) ?? true;
          if (currentFallbackVisible !== fallbackVisible) {
            marker.billboard.show = new Cesium.ConstantProperty(fallbackVisible);
          }
        }
        if (marker.label) {
          const currentText = marker.label.text?.getValue(viewer.clock.currentTime);
          if (currentText !== fleetDrone.droneName) {
            marker.label.text = new Cesium.ConstantProperty(fleetDrone.droneName);
          }
        }
      }
      if (marker.show !== true) marker.show = true;
    });
    fleetMarkerIds.forEach((markerId) => {
      if (!nextFleetMarkerIds.has(markerId)) viewer.entities.removeById(markerId);
    });
    fleetDroneModels.forEach((entry, droneId) => {
      if (!activeFleetDroneIds.has(droneId)) {
        entry.model?.destroy();
        fleetDroneModels.delete(droneId);
      }
    });
    fleetMarkerIds.clear();
    nextFleetMarkerIds.forEach((markerId) => fleetMarkerIds.add(markerId));
    const entity = viewer.entities.getById("ms-vehicle");
    const homePoint = viewer.entities.getById("ms-home-point");
    const setHomePointVisible = (visible: boolean) => {
      if (homePoint && homePoint.show !== visible) {
        homePoint.show = visible;
        viewer.scene.requestRender();
      }
    };
    if (settleRef.current > 0) {
      settleRef.current -= 1;
      viewer.scene.requestRender();
    }
    const activeCaptureId = previewCaptureRef.current;
    /* The preview layer owns the capture-scan overlay and its mission geometry updates. */
    if (activeCaptureId !== renderedPreviewCaptureRef.current || activeMission !== renderedPreviewMissionRef.current) {
      removeSceneEntitiesInLayer(viewer.entities, "preview");
      if (activeCaptureId) {
        const currentMission = activeMission;
        const waypoint = currentMission.waypoints.find(
          (item) => item.id === activeCaptureId && item.actions.some((action) => action.kind === "photo"),
        );
        if (waypoint) {
          const routes = getMissionRoutes(currentMission);
          const routeId = waypoint.routeId ?? routes[0]?.id;
          const photoWaypoints = waypoint.generatedByArea
            ? currentMission.waypoints
                .filter((item) => item.generatedByArea === waypoint.generatedByArea)
                .sort((a, b) => a.seq - b.seq)
            : getMissionRouteWaypoints(currentMission, routeId ?? "");
          const index = photoWaypoints.findIndex((item) => item.id === waypoint.id);
          const next = index >= 0 ? photoWaypoints[index + 1] : undefined;
          const prior = index > 0 ? photoWaypoints[index - 1] : undefined;
          const dx = next ? next.x - waypoint.x : prior ? waypoint.x - prior.x : 0;
          const dy = next ? next.y - waypoint.y : prior ? waypoint.y - prior.y : 1;
          const length = Math.max(0.001, Math.hypot(dx, dy));
          const gimbalAngles = resolveFirstCaptureGimbalAngles(currentMission, waypoint);
          const camProfile = resolveDroneCameraProfile(currentMission.droneId, currentMission.vehicle);
          const gH = missionWaypointGroundElevation(viewer, Cesium, currentMission, activeOrigin, waypoint);
          const originWorld = { x: waypoint.x, y: waypoint.y, z: gH + Math.max(0.5, waypoint.z) };
          const surfaceZAt = (x: number, y: number) =>
            missionGroundElevation(viewer, Cesium, currentMission, activeOrigin, { x, y }) +
            MOCK_FOOTPRINT_RENDER_LIFT_M;
          const rays = gimbalAngles
            ? resolveCameraRaysEnu(
                { x: dx / length, y: dy / length },
                gimbalAngles,
                computeCameraBeamTanHalfFov(camProfile),
              )
            : null;
          const footprint =
            rays && projectTerrainFootprintLoop(originWorld, rays.cornerRays, rays.boresightHoriz, 800, surfaceZAt);
          if (footprint && footprint.corners.length >= 3) {
            const toCart = (p: { x: number; y: number; z: number }) => {
              const geo = enuToLngLat(p.x, p.y, activeOrigin);
              return Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, p.z);
            };
            const origin = toCart(originWorld);
            const corners = footprint.corners.map(toCart);
            const loop = footprint.loop.map(toCart);
            const scanColor = Cesium.Color.fromCssColorString("#ea4335");
            const useTerrain = footprint.hasRelief && Cesium.ClassificationType?.TERRAIN !== undefined;
            corners.forEach((corner, i) => {
              const edgePts = footprint.edges[i]?.map(toCart) ?? [];
              viewer.entities.add({
                id: `ms-preview-scan-ray-${i}`,
                polyline: {
                  positions: [origin, corner],
                  width: 2.8,
                  material: scanColor.withAlpha(0.98),
                  arcType: Cesium.ArcType.NONE,
                },
              });
              viewer.entities.add({
                id: `ms-preview-scan-face-${i}`,
                polygon: {
                  hierarchy: new Cesium.PolygonHierarchy([origin, ...edgePts]),
                  perPositionHeight: true,
                  material: scanColor.withAlpha(0.2),
                },
              });
            });
            if (loop[0]) {
              viewer.entities.add({
                id: "ms-preview-scan-ground-outline",
                polyline: {
                  positions: [...loop, loop[0]],
                  width: 3,
                  material: scanColor,
                  arcType: Cesium.ArcType.NONE,
                },
              });
            }
            viewer.entities.add({
              id: "ms-preview-scan-ground-fill",
              polygon: {
                hierarchy: new Cesium.PolygonHierarchy(loop),
                material: scanColor.withAlpha(0.28),
                ...(useTerrain
                  ? { classificationType: Cesium.ClassificationType.TERRAIN }
                  : { perPositionHeight: true, outline: true, outlineColor: scanColor }),
              },
            });
          }
        }
      }
      renderedPreviewCaptureRef.current = activeCaptureId;
      renderedPreviewMissionRef.current = activeMission;
      viewer.scene.requestRender();
    }
    if (!entity) {
      setHomePointVisible(true);
      if (droneModel && lastVehicleVisible) {
        droneModel.setPose(Cesium.Cartesian3.ZERO, lastVehicleHeading ?? 0, false);
      }
      lastVehicleVisible = false;
      lastDroneModelState = droneModelState;
      return;
    }
    const previewPosition = previewPositionRef.current;
    const vehicleVisible = simActiveRef.current || previewPosition !== null;
    const visibilityChanged = vehicleVisible !== lastVehicleVisible;
    const modelStateChanged = droneModelState !== lastDroneModelState;
    if (entity.show !== vehicleVisible) {
      entity.show = vehicleVisible;
      viewer.scene.requestRender();
    }
    if (entity.billboard) {
      const fallbackVisible = droneModelState !== "ready";
      const currentFallbackVisible = entity.billboard.show?.getValue(viewer.clock.currentTime) ?? true;
      if (currentFallbackVisible !== fallbackVisible) {
        entity.billboard.show = new Cesium.ConstantProperty(fallbackVisible);
      }
    }
    if (!vehicleVisible) {
      setHomePointVisible(true);
      if (droneModel && (visibilityChanged || modelStateChanged)) {
        droneModel.setPose(Cesium.Cartesian3.ZERO, lastVehicleHeading ?? 0, false);
      }
      lastVehicleVisible = false;
      lastDroneModelState = droneModelState;
      return;
    }
    let position = previewPosition;
    let heading = lastVehicleHeading ?? 0;
    let simT = 0;
    if (simActiveRef.current && p) {
      simT = reducedRef.current ? Math.floor(clockRef.current) : clockRef.current;
      const sample = samplePlan(p, simT);
      position = sample.pos;
      heading = (sample.yawDeg * Math.PI) / 180;
    } else if (previewPosition) {
      const primaryPreviewHeading = previewFleetPoses[0]?.heading;
      if (typeof primaryPreviewHeading === "number" && Number.isFinite(primaryPreviewHeading)) {
        heading = primaryPreviewHeading;
      } else {
        const route = getMissionRoutes(activeMission)[0];
        const waypoints = route ? getMissionRouteWaypoints(activeMission, route.id) : [];
        if (waypoints.length > 1) {
          const first = waypoints[0];
          const second = waypoints[1];
          if (first && second) heading = Math.atan2(second.x - first.x, second.y - first.y);
        }
      }
    }
    if (!position) return;
    const cartesian = toWorldCartesian(
      { ...position, z: Math.max(position.z, 0.3) },
      simActiveRef.current ? p : null,
      simT,
    );
    if (simActiveRef.current && p) {
      if (followedSecondary.pose) {
        onSimulationPose(followedSecondary.pose.cartesian, followedSecondary.pose.heading);
      } else {
        onSimulationPose(cartesian, heading);
      }
    }
    const homeCartesian = homePoint?.position?.getValue(viewer.clock.currentTime);
    const vehicleCanvas = viewer.scene.cartesianToCanvasCoordinates(cartesian);
    const homeCanvas = homeCartesian ? viewer.scene.cartesianToCanvasCoordinates(homeCartesian) : undefined;
    const markersOverlap =
      vehicleCanvas && homeCanvas && Math.hypot(vehicleCanvas.x - homeCanvas.x, vehicleCanvas.y - homeCanvas.y) < 44;
    setHomePointVisible(!markersOverlap || droneModelState !== "ready");
    const moved =
      !lastVehiclePosition ||
      Math.hypot(
        position.x - lastVehiclePosition.x,
        position.y - lastVehiclePosition.y,
        position.z - lastVehiclePosition.z,
      ) > 0.01;
    // Terrain sampling can resolve after the mission pose is first read.
    // Compare the final ECEF pose too, so a terrain-height change refreshes
    // the entity and model even when the authored ENU pose is stationary.
    const renderedPositionChanged =
      !lastVehicleCartesian || Cesium.Cartesian3.distance(cartesian, lastVehicleCartesian) > 0.01;
    const turned = lastVehicleHeading === null || Math.abs(heading - lastVehicleHeading) > 0.001;
    if (!moved && !renderedPositionChanged && !turned && !visibilityChanged && !modelStateChanged) return;
    const prop = entity.position as unknown as {
      setValue?: (v: import("cesium").Cartesian3) => void;
    };
    if (prop && typeof prop.setValue === "function") prop.setValue(cartesian);
    else entity.position = new Cesium.ConstantPositionProperty(cartesian);
    droneModel?.setPose(cartesian, heading, vehicleVisible && droneModelState === "ready");
    lastVehiclePosition = position;
    lastVehicleCartesian = Cesium.Cartesian3.clone(cartesian);
    lastVehicleHeading = heading;
    lastVehicleVisible = vehicleVisible;
    lastDroneModelState = droneModelState;
    viewer.scene.requestRender();
  };
  const wakeOnRender = () => scheduleTick();
  viewer.scene.preUpdate.addEventListener(wakeOnRender);
  scheduleTick();
  return () => {
    if (raf) cancelAnimationFrame(raf);
    viewer.scene.preUpdate.removeEventListener(wakeOnRender);
    fleetMarkerIds.forEach((markerId) => viewer.entities.removeById(markerId));
    fleetMarkerIds.clear();
    fleetDroneModels.forEach((entry) => entry.model?.destroy());
    fleetDroneModels.clear();
  };
}
