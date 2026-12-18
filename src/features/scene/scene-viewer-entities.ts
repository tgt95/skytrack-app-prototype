import type { Viewer } from "cesium";
import type { StudioMission } from "@/domain/mission-model";
import {
  getMissionRouteWaypoints,
  getMissionRoutes,
  missionOrigin,
  projectMockReconFootprintToGround,
} from "@/domain/mission-model";
import { samplePlan, type SimPlan } from "@/features/simulation/simulation";
import { resolveFirstCaptureGimbalAngles } from "./resolve-capture-gimbal-angles";
import { resolveDroneCameraProfile } from "@/shared/drone-camera";
import { MOCK_FOOTPRINT_RENDER_LIFT_M, enuToLngLat } from "./mission-scene-helpers";
import { missionRenderedHeight } from "./mission-ground-elevation";
import { removeSceneEntitiesInLayer } from "./scene-entity-ownership";
import type { MissionDroneModelState } from "./mission-drone-model";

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
  simActiveRef: MutableRef<boolean>;
  reducedRef: MutableRef<boolean>;
  clockRef: MutableRef<number>;
  onSimulationPose: (position: import("cesium").Cartesian3, heading: number) => void;
  getDroneModel: () => {
    setPose: (position: import("cesium").Cartesian3, heading: number, visible: boolean) => void;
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
    simActiveRef,
    reducedRef,
    clockRef,
    onSimulationPose,
    getDroneModel,
    getDroneModelState,
  } = args;
  let raf = 0;
  let droneModelState = getDroneModelState();
  let droneModel = getDroneModel();
  let lastVehiclePosition: { x: number; y: number; z: number } | null = null;
  let lastVehicleCartesian: import("cesium").Cartesian3 | null = null;
  let lastVehicleHeading: number | null = null;
  let lastVehicleVisible = false;
  let lastDroneModelState: MissionDroneModelState = droneModelState;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    if (viewer.isDestroyed()) return;
    droneModel = getDroneModel();
    droneModelState = getDroneModelState();
    const p = planRef.current;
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
    const activeMission = missionRef.current;
    /* The preview layer owns the capture-scan overlay: it removes and
         re-renders its own entities when the captured waypoint or the
         mission geometry changed. No other layer touches them. */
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
          const groundEnu = gimbalAngles
            ? projectMockReconFootprintToGround(
                waypoint,
                { x: dx / length, y: dy / length },
                gimbalAngles.pitch,
                0,
                { rollDeg: gimbalAngles.roll, yawDeg: gimbalAngles.yaw },
                resolveDroneCameraProfile(currentMission.droneId, currentMission.vehicle),
              )
            : null;
          if (groundEnu && groundEnu.length >= 3) {
            const ground = groundEnu.map((point) => {
              const geo = enuToLngLat(point.x, point.y, missionOrigin(missionRef.current));
              return Cesium.Cartesian3.fromDegrees(
                geo.lng,
                geo.lat,
                missionRenderedHeight(viewer, Cesium, missionRef.current, missionOrigin(missionRef.current), {
                  ...point,
                  z: MOCK_FOOTPRINT_RENDER_LIFT_M,
                }),
              );
            });
            const originGeo = enuToLngLat(waypoint.x, waypoint.y, missionOrigin(missionRef.current));
            const origin = Cesium.Cartesian3.fromDegrees(
              originGeo.lng,
              originGeo.lat,
              missionRenderedHeight(viewer, Cesium, missionRef.current, missionOrigin(missionRef.current), {
                ...waypoint,
                z: Math.max(0.5, waypoint.z),
              }),
            );
            const scanColor = Cesium.Color.fromCssColorString("#ea4335");
            ground.forEach((corner, cornerIndex) => {
              const nextCorner = ground[(cornerIndex + 1) % ground.length];
              if (!nextCorner) return;
              viewer.entities.add({
                id: `ms-preview-scan-ray-${cornerIndex}`,
                polyline: {
                  positions: [origin, corner],
                  width: 2.8,
                  material: scanColor.withAlpha(0.98),
                  arcType: Cesium.ArcType.NONE,
                },
              });
              viewer.entities.add({
                id: `ms-preview-scan-face-${cornerIndex}`,
                polygon: {
                  hierarchy: new Cesium.PolygonHierarchy([origin, corner, nextCorner]),
                  perPositionHeight: true,
                  material: scanColor.withAlpha(0.2),
                },
              });
            });
            const firstGround = ground[0];
            if (firstGround) {
              viewer.entities.add({
                id: "ms-preview-scan-ground-outline",
                polyline: {
                  positions: [...ground, firstGround],
                  width: 3,
                  material: scanColor,
                  arcType: Cesium.ArcType.NONE,
                },
              });
            }
            viewer.entities.add({
              id: "ms-preview-scan-ground-fill",
              polygon: {
                hierarchy: new Cesium.PolygonHierarchy(ground),
                perPositionHeight: true,
                material: scanColor.withAlpha(0.28),
                outline: true,
                outlineColor: scanColor,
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
    if (simActiveRef.current && p) {
      const t = reducedRef.current ? Math.floor(clockRef.current) : clockRef.current;
      const sample = samplePlan(p, t);
      position = sample.pos;
      if (sample.targetSeq !== null) {
        heading = (sample.yawDeg * Math.PI) / 180;
      }
    } else if (previewPosition) {
      const route = getMissionRoutes(missionRef.current)[0];
      const waypoints = route ? getMissionRouteWaypoints(missionRef.current, route.id) : [];
      if (waypoints.length > 1) {
        const first = waypoints[0];
        const second = waypoints[1];
        if (first && second) heading = Math.atan2(second.x - first.x, second.y - first.y);
      }
    }
    if (!position) return;
    const g = enuToLngLat(position.x, position.y, missionOrigin(missionRef.current));
    const cartesian = Cesium.Cartesian3.fromDegrees(
      g.lng,
      g.lat,
      missionRenderedHeight(viewer, Cesium, missionRef.current, missionOrigin(missionRef.current), {
        ...position,
        z: Math.max(position.z, 0.3),
      }),
    );
    if (simActiveRef.current && p) onSimulationPose(cartesian, heading);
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
  raf = requestAnimationFrame(tick);
  return () => {
    if (raf) cancelAnimationFrame(raf);
  };
}
