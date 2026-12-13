import type { Viewer } from "cesium";
import {
  getEffectiveGimbalAnglesByAction,
  getMissionRouteWaypoints,
  getMissionRoutes,
  getMockCameraRayEnu,
  missionOrigin,
  projectMockReconFootprintToGround,
  type EnuPoint,
  type GimbalAngles,
  type StudioMission,
  type Waypoint,
} from "@/domain/mission-model";
import { computeCameraBeamTanHalfFov, type DroneCameraProfile } from "@/domain/drone-camera";
import { resolveDroneCameraProfile } from "@/shared/drone-camera";
import { MOCK_FOOTPRINT_RENDER_LIFT_M, enuToLngLat } from "./mission-scene-helpers";
import { missionRenderedHeight } from "./mission-ground-elevation";
import { clipRayEndpoint, computeClippedSweepEnu, normalizeRay3D, type Enu3D } from "./beam-frustum-clipper";
import { resolveCaptureGimbalAngles, resolveWaypointPreviewGimbalAngles } from "./resolve-capture-gimbal-angles";
import { removeSceneEntitiesInLayer } from "./scene-entity-ownership";

type CesiumNS = typeof import("cesium");
export type FrustumGeometry = {
  compactBase: import("cesium").Cartesian3[];
  expandedBase: import("cesium").Cartesian3[];
  compactRays: import("cesium").Cartesian3[];
  expandedRays: import("cesium").Cartesian3[];
  compactFaces: import("cesium").Cartesian3[][];
  expandedFaces: import("cesium").Cartesian3[][];
};

interface SyncCaptureEntitiesParams {
  viewer: Viewer;
  Cesium: CesiumNS;
  mission: StudioMission;
  cameraProfile?: Pick<DroneCameraProfile, "sensorWidthMm" | "sensorHeightMm" | "focalLengthMm">;
  focusedPhotoWaypointId: string | null;
  selectedWaypointId?: string | null;
  showPhotoMarkers: boolean;
  showCameraFootprint: boolean;
  footprintOpacity: number;
}

const IMAGE_CORNERS = [
  { right: -1, imageUp: -1 },
  { right: 1, imageUp: -1 },
  { right: 1, imageUp: 1 },
  { right: -1, imageUp: 1 },
] as const;

/** Minimum downward boresight Z-component (~-3 deg pitch) to sweep beam onto ground surface. */
const SURFACE_SWEEP_MIN_DOWNWARD = 0.05;

function toCartesian(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  geoOrigin: ReturnType<typeof missionOrigin>,
  point: Enu3D,
) {
  const pos = enuToLngLat(point.x, point.y, geoOrigin);
  return Cesium.Cartesian3.fromDegrees(
    pos.lng,
    pos.lat,
    missionRenderedHeight(viewer, Cesium, mission, geoOrigin, point),
  );
}

function buildBeamGeometry(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  geoOrigin: ReturnType<typeof missionOrigin>,
  waypoint: Waypoint,
  forward: EnuPoint,
  gimbalAngles: GimbalAngles,
  beamFov: { tanHalfHfov: number; tanHalfVfov: number },
  maxGroundLengthM: number | null,
  airborneLengthM = maxGroundLengthM ?? 2.4,
) {
  const geo = enuToLngLat(waypoint.x, waypoint.y, geoOrigin);
  const originEnu: Enu3D = { x: waypoint.x, y: waypoint.y, z: waypoint.z };
  const origin = Cesium.Cartesian3.fromDegrees(
    geo.lng,
    geo.lat,
    missionRenderedHeight(viewer, Cesium, mission, geoOrigin, waypoint),
  );
  const groundZ = MOCK_FOOTPRINT_RENDER_LIFT_M;
  const gimbalRot = { rollDeg: gimbalAngles.roll, yawDeg: gimbalAngles.yaw };
  const rawCenterRay = getMockCameraRayEnu(forward, gimbalAngles.pitch, 0, 0, gimbalRot);
  const centerRay = rawCenterRay ? normalizeRay3D(rawCenterRay) : null;
  const boresightHorizLen = centerRay ? Math.hypot(centerRay.x, centerRay.y) : 0;
  const boresightHoriz =
    centerRay && boresightHorizLen > 1e-4
      ? { x: centerRay.x / boresightHorizLen, y: centerRay.y / boresightHorizLen }
      : forward;
  const sweepToGround =
    maxGroundLengthM !== null &&
    waypoint.z > groundZ &&
    centerRay !== null &&
    -centerRay.z >= SURFACE_SWEEP_MIN_DOWNWARD;

  const cornerRays: Enu3D[] = [];
  for (const corner of IMAGE_CORNERS) {
    const ray = getMockCameraRayEnu(
      forward,
      gimbalAngles.pitch,
      corner.right * beamFov.tanHalfHfov,
      corner.imageUp * beamFov.tanHalfVfov,
      gimbalRot,
    );
    if (ray) cornerRays.push(normalizeRay3D(ray));
  }

  let base: import("cesium").Cartesian3[] = [];
  let faces: import("cesium").Cartesian3[][] = [];
  let rayEnds: import("cesium").Cartesian3[] = [];
  let groundFootprint: import("cesium").Cartesian3[] = [];
  let farCap: import("cesium").Cartesian3[] = [];

  if (cornerRays.length === 4) {
    if (sweepToGround && maxGroundLengthM !== null) {
      const clipped = computeClippedSweepEnu(originEnu, cornerRays, boresightHoriz, groundZ, maxGroundLengthM);
      rayEnds = clipped.rayEnds.map((pt) => toCartesian(viewer, Cesium, mission, geoOrigin, pt));
      base = rayEnds;
      faces = clipped.faces.map((face) => face.map((pt) => toCartesian(viewer, Cesium, mission, geoOrigin, pt)));
      groundFootprint = clipped.groundFootprint.map((pt) => toCartesian(viewer, Cesium, mission, geoOrigin, pt));
      farCap = clipped.farCap.map((pt) => toCartesian(viewer, Cesium, mission, geoOrigin, pt));
    } else {
      const dist =
        maxGroundLengthM === null ? Math.max(1.2, Math.min(4.5, Math.abs(waypoint.z) * 0.035)) : airborneLengthM;
      const baseEnu = cornerRays.map((ray) => ({
        x: waypoint.x + ray.x * dist,
        y: waypoint.y + ray.y * dist,
        z: Math.max(0.5, waypoint.z + ray.z * dist),
      }));
      base = baseEnu.map((pt) => toCartesian(viewer, Cesium, mission, geoOrigin, pt));
      rayEnds = base;
      faces = base.flatMap((corner, face) => {
        const next = base[(face + 1) % base.length];
        return next ? [[origin, corner, next]] : [];
      });
      farCap = base;
    }
  }

  let centerAxisStart: import("cesium").Cartesian3 | null = null;
  let centerAxisEnd: import("cesium").Cartesian3 | null = null;
  if (centerRay && maxGroundLengthM !== null) {
    const endEnu = sweepToGround
      ? clipRayEndpoint(originEnu, centerRay, boresightHoriz, groundZ, maxGroundLengthM)
      : {
          x: waypoint.x + centerRay.x * airborneLengthM,
          y: waypoint.y + centerRay.y * airborneLengthM,
          z: Math.max(0.5, waypoint.z + centerRay.z * airborneLengthM),
        };
    const dx = endEnu.x - waypoint.x;
    const dy = endEnu.y - waypoint.y;
    const dz = endEnu.z - waypoint.z;
    const segLen = Math.hypot(dx, dy, dz);
    const arrowLen = Math.min(18, segLen * 0.22);
    const splitT = segLen > 0.5 ? Math.max(0.5, 1 - arrowLen / segLen) : 0.8;
    const splitGeo = enuToLngLat(waypoint.x + dx * splitT, waypoint.y + dy * splitT, geoOrigin);
    const endGeo = enuToLngLat(endEnu.x, endEnu.y, geoOrigin);
    centerAxisStart = Cesium.Cartesian3.fromDegrees(
      splitGeo.lng,
      splitGeo.lat,
      missionRenderedHeight(viewer, Cesium, mission, geoOrigin, {
        x: waypoint.x + dx * splitT,
        y: waypoint.y + dy * splitT,
        z: waypoint.z + dz * splitT,
      }),
    );
    centerAxisEnd = Cesium.Cartesian3.fromDegrees(
      endGeo.lng,
      endGeo.lat,
      missionRenderedHeight(viewer, Cesium, mission, geoOrigin, endEnu),
    );
  }

  return {
    origin,
    base,
    rayEnds,
    rays: rayEnds.flatMap((corner) => [origin, corner]),
    faces,
    groundFootprint,
    farCap,
    centerAxisStart,
    centerAxisEnd,
  };
}

/** Rebuilds photo frustums and ground footprints in the capture layer. */
export function syncCaptureEntities({
  viewer,
  Cesium,
  mission,
  cameraProfile,
  focusedPhotoWaypointId,
  selectedWaypointId = null,
  showPhotoMarkers,
  showCameraFootprint,
  footprintOpacity,
}: SyncCaptureEntitiesParams): Map<string, FrustumGeometry> {
  const geoOrigin = missionOrigin(mission);
  const resolvedCameraProfile = cameraProfile ?? resolveDroneCameraProfile(mission.droneId, mission.vehicle);
  const beamFov = computeCameraBeamTanHalfFov(resolvedCameraProfile);
  const frustumGeomMap = new Map<string, FrustumGeometry>();
  const gimbalAnglesByAction = getEffectiveGimbalAnglesByAction(mission);
  removeSceneEntitiesInLayer(viewer.entities, "capture");
  const routes = getMissionRoutes(mission);
  for (const waypoint of mission.waypoints) {
    const photos = waypoint.actions.filter((action) => action.kind === "photo");
    const hasGimbalAction = waypoint.actions.some((action) => action.kind === "gimbal-angle");
    const isSelectedGimbal = selectedWaypointId === waypoint.id && hasGimbalAction;
    if (photos.length === 0 && !isSelectedGimbal) continue;

    const routeId = waypoint.routeId ?? routes[0]?.id;
    const routeWaypoints = waypoint.generatedByArea
      ? mission.waypoints
          .filter((item) => item.generatedByArea === waypoint.generatedByArea)
          .sort((a, b) => a.seq - b.seq)
      : getMissionRouteWaypoints(mission, routeId ?? "");
    const index = routeWaypoints.findIndex((item) => item.id === waypoint.id);
    const next = routeWaypoints[index + 1];
    const prior = routeWaypoints[index - 1];
    const dx = next ? next.x - waypoint.x : prior ? waypoint.x - prior.x : 0;
    const dy = next ? next.y - waypoint.y : prior ? waypoint.y - prior.y : 1;
    const length = Math.max(0.001, Math.hypot(dx, dy));
    const forward = { x: dx / length, y: dy / length };

    const firstPhoto = photos[0];
    if (!isSelectedGimbal && !firstPhoto) continue;
    let gimbalAngles: GimbalAngles;
    if (isSelectedGimbal) {
      gimbalAngles = resolveWaypointPreviewGimbalAngles(mission, waypoint, gimbalAnglesByAction) ?? {
        roll: 0,
        pitch: 0,
        yaw: 0,
      };
    } else if (firstPhoto) {
      gimbalAngles = resolveCaptureGimbalAngles(mission, waypoint, firstPhoto.id, gimbalAnglesByAction);
    } else {
      continue;
    }
    const selectedCapture = isSelectedGimbal || (showPhotoMarkers && focusedPhotoWaypointId === waypoint.id);
    const showThisPhotoMarker =
      photos.length > 0 && showPhotoMarkers && (focusedPhotoWaypointId === null || selectedCapture);
    const footprintEnu = projectMockReconFootprintToGround(
      waypoint,
      forward,
      gimbalAngles.pitch,
      0,
      { rollDeg: gimbalAngles.roll, yawDeg: gimbalAngles.yaw },
      resolvedCameraProfile,
    );
    const footprintGround =
      footprintEnu?.map((point) => {
        const ground = enuToLngLat(point.x, point.y, geoOrigin);
        return Cesium.Cartesian3.fromDegrees(
          ground.lng,
          ground.lat,
          missionRenderedHeight(viewer, Cesium, mission, geoOrigin, {
            ...point,
            z: MOCK_FOOTPRINT_RENDER_LIFT_M,
          }),
        );
      }) ?? null;

    const beamLengthM = Math.max(100, Math.min(420, Math.max(waypoint.z, 25) * 3.5));

    if (selectedCapture) {
      const beam = buildBeamGeometry(
        viewer,
        Cesium,
        mission,
        geoOrigin,
        waypoint,
        forward,
        gimbalAngles,
        beamFov,
        beamLengthM,
        beamLengthM,
      );
      const beamColor = Cesium.Color.fromCssColorString("#25d885");
      if (beam.rayEnds.length === 4) {
        if (beam.groundFootprint.length >= 3) {
          viewer.entities.add({
            id: `ms-photo-hover-footprint-${waypoint.id}`,
            show: true,
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy(beam.groundFootprint),
              perPositionHeight: true,
              material: beamColor.withAlpha(0.28),
              outline: true,
              outlineColor: beamColor.withAlpha(0.92),
            },
          });
        }
        const firstFarCap = beam.farCap[0];
        if (beam.farCap.length >= 3 && firstFarCap) {
          viewer.entities.add({
            id: `ms-photo-focus-ground-${waypoint.id}`,
            polyline: {
              positions: [...beam.farCap, firstFarCap],
              width: 2.0,
              material: beamColor.withAlpha(0.92),
              arcType: Cesium.ArcType.NONE,
            },
          });
          viewer.entities.add({
            id: `ms-photo-focus-cap-${waypoint.id}`,
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy(beam.farCap),
              perPositionHeight: true,
              material: beamColor.withAlpha(0.1),
            },
          });
        }
        beam.rayEnds.forEach((corner, cornerIndex) => {
          viewer.entities.add({
            id: `ms-photo-focus-ray-${waypoint.id}-${cornerIndex}`,
            polyline: {
              positions: [beam.origin, corner],
              width: 2.0,
              material: beamColor.withAlpha(0.92),
              arcType: Cesium.ArcType.NONE,
            },
          });
          const sideFace = beam.faces[cornerIndex];
          if (sideFace && sideFace.length >= 3) {
            viewer.entities.add({
              id: `ms-photo-focus-face-${waypoint.id}-${cornerIndex}`,
              polygon: {
                hierarchy: new Cesium.PolygonHierarchy(sideFace),
                perPositionHeight: true,
                material: beamColor.withAlpha(0.22),
              },
            });
          }
        });
        if (beam.centerAxisStart && beam.centerAxisEnd) {
          viewer.entities.add({
            id: `ms-photo-focus-axis-${waypoint.id}`,
            polyline: {
              positions: [beam.origin, beam.centerAxisStart],
              width: 2.0,
              material: new Cesium.PolylineDashMaterialProperty({
                color: beamColor.withAlpha(0.95),
                dashLength: 12,
              }),
              arcType: Cesium.ArcType.NONE,
            },
          });
          viewer.entities.add({
            id: `ms-photo-focus-arrow-${waypoint.id}`,
            polyline: {
              positions: [beam.centerAxisStart, beam.centerAxisEnd],
              width: 10,
              material: new Cesium.PolylineArrowMaterialProperty(beamColor.withAlpha(0.98)),
              arcType: Cesium.ArcType.NONE,
            },
          });
        }
      }
      frustumGeomMap.set(waypoint.id, {
        compactBase: [],
        expandedBase: [],
        compactRays: [],
        expandedRays: [],
        compactFaces: [],
        expandedFaces: [],
      });
    } else if (showThisPhotoMarker) {
      const compact = buildBeamGeometry(
        viewer,
        Cesium,
        mission,
        geoOrigin,
        waypoint,
        forward,
        gimbalAngles,
        beamFov,
        null,
      );
      const expanded = buildBeamGeometry(
        viewer,
        Cesium,
        mission,
        geoOrigin,
        waypoint,
        forward,
        gimbalAngles,
        beamFov,
        beamLengthM,
        beamLengthM,
      );
      if (expanded.groundFootprint.length >= 3) {
        const hoverColor = Cesium.Color.fromCssColorString("#25d885");
        viewer.entities.add({
          id: `ms-photo-hover-footprint-${waypoint.id}`,
          show: false,
          polygon: {
            hierarchy: new Cesium.PolygonHierarchy(expanded.groundFootprint),
            perPositionHeight: true,
            material: hoverColor.withAlpha(0.32),
            outline: true,
            outlineColor: hoverColor.withAlpha(0.92),
          },
        });
      }
      const compactFirst = compact.base[0];
      const compactLoop = compact.base.length >= 3 && compactFirst ? [...compact.base, compactFirst] : [];
      const expandedRing =
        expanded.farCap.length >= 3
          ? expanded.farCap
          : expanded.groundFootprint.length >= 3
            ? expanded.groundFootprint
            : expanded.rayEnds;
      const expandedFirst = expandedRing[0];
      const expandedLoop = expandedRing.length >= 3 && expandedFirst ? [...expandedRing, expandedFirst] : [];
      frustumGeomMap.set(waypoint.id, {
        compactBase: compactLoop,
        expandedBase: expandedLoop,
        compactRays: compact.rays,
        expandedRays: expanded.rays,
        compactFaces: compact.faces,
        expandedFaces: expanded.faces,
      });
      const frustumColor = Cesium.Color.fromCssColorString("#68d7e2").withAlpha(0.92);
      viewer.entities.add({
        id: `ms-photo-base-${waypoint.id}`,
        polyline: {
          positions: compactFirst ? [...compact.base, compactFirst] : [],
          width: 1.8,
          material: frustumColor,
          arcType: Cesium.ArcType.NONE,
        },
      });
      viewer.entities.add({
        id: `ms-photo-rays-${waypoint.id}`,
        polyline: {
          positions: compact.rays,
          width: 1.8,
          material: frustumColor,
          arcType: Cesium.ArcType.NONE,
        },
      });
      for (let face = 0; face < 4; face += 1) {
        const points = compact.faces[face];
        if (!points) continue;
        viewer.entities.add({
          id: `ms-photo-face-${waypoint.id}-${face}`,
          polygon: {
            hierarchy: new Cesium.PolygonHierarchy(points),
            perPositionHeight: true,
            material: Cesium.Color.fromCssColorString("#68d7e2").withAlpha(0.16),
          },
        });
      }
    }

    if (!showCameraFootprint || !footprintGround || photos.length === 0) continue;
    viewer.entities.add({
      id: `ms-camera-footprint-${waypoint.id}`,
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy(footprintGround),
        perPositionHeight: true,
        material: Cesium.Color.fromCssColorString("#25d885").withAlpha(
          Math.max(0, Math.min(100, footprintOpacity)) / 100,
        ),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString("#16a96c"),
      },
    });
  }
  return frustumGeomMap;
}
