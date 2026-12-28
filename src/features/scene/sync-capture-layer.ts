import type { Viewer } from "cesium";
import {
  getEffectiveGimbalAnglesByAction,
  getMissionRouteWaypoints,
  getMissionRoutes,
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
import { missionGroundElevation, missionWaypointGroundElevation } from "./mission-ground-elevation";
import {
  clipRayEndpoint,
  computeTerrainSweepWorldEnu,
  hasZRelief,
  intersectRayWithTerrain,
  projectTerrainFootprintLoop,
  resolveCameraRaysEnu,
  type Enu3D,
} from "./beam-frustum-clipper";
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

/** Minimum downward boresight Z-component (~-3 deg pitch) to sweep beam onto ground surface. */
const SURFACE_SWEEP_MIN_DOWNWARD = 0.05;

function toWorldCartesian(Cesium: CesiumNS, geoOrigin: ReturnType<typeof missionOrigin>, point: Enu3D) {
  const pos = enuToLngLat(point.x, point.y, geoOrigin);
  return Cesium.Cartesian3.fromDegrees(pos.lng, pos.lat, point.z);
}

function toCartesian(
  Cesium: CesiumNS,
  geoOrigin: ReturnType<typeof missionOrigin>,
  baseGroundElevation: number,
  point: Enu3D,
) {
  return toWorldCartesian(Cesium, geoOrigin, { x: point.x, y: point.y, z: baseGroundElevation + point.z });
}

function addFootprintEntity(
  viewer: Viewer,
  Cesium: CesiumNS,
  id: string,
  outlineId: string,
  positions: import("cesium").Cartesian3[],
  fillColor: import("cesium").Color,
  outlineColor: import("cesium").Color,
  show: boolean,
  draped: boolean,
) {
  const useTerrain = draped && Cesium.ClassificationType?.TERRAIN !== undefined;
  const polygon = useTerrain
    ? {
        hierarchy: new Cesium.PolygonHierarchy(positions),
        classificationType: Cesium.ClassificationType.TERRAIN,
        material: fillColor,
      }
    : {
        hierarchy: new Cesium.PolygonHierarchy(positions),
        perPositionHeight: true,
        material: fillColor,
        outline: true,
        outlineColor,
      };
  viewer.entities.add({ id, show, polygon });
  if (useTerrain) {
    const first = positions[0];
    viewer.entities.add({
      id: outlineId,
      show,
      polyline: {
        positions: first ? [...positions, first] : [],
        width: 2,
        material: outlineColor,
        arcType: Cesium.ArcType.NONE,
      },
    });
  }
}

interface BeamBuildCtx {
  Cesium: CesiumNS;
  geoOrigin: ReturnType<typeof missionOrigin>;
  baseGroundElevation: number;
  surfaceZAt: (x: number, y: number) => number;
  waypoint: Waypoint;
  centerRay: Enu3D | null;
  boresightHoriz: EnuPoint;
  cornerRays: Enu3D[];
}

function buildBeamGeometry(
  ctx: BeamBuildCtx,
  maxGroundLengthM: number | null,
  airborneLengthM = maxGroundLengthM ?? 2.4,
) {
  const { Cesium, geoOrigin, baseGroundElevation, surfaceZAt, waypoint, centerRay, boresightHoriz, cornerRays } = ctx;
  const originEnu: Enu3D = { x: waypoint.x, y: waypoint.y, z: waypoint.z };
  const originWorld: Enu3D = { x: waypoint.x, y: waypoint.y, z: baseGroundElevation + waypoint.z };
  const origin = toWorldCartesian(Cesium, geoOrigin, originWorld);
  const sweepToGround =
    maxGroundLengthM !== null &&
    originWorld.z > surfaceZAt(waypoint.x, waypoint.y) &&
    centerRay !== null &&
    -centerRay.z >= SURFACE_SWEEP_MIN_DOWNWARD;

  let base: import("cesium").Cartesian3[] = [];
  let faces: import("cesium").Cartesian3[][] = [];
  let rayEnds: import("cesium").Cartesian3[] = [];
  let groundFootprint: import("cesium").Cartesian3[] = [];
  let farCap: import("cesium").Cartesian3[] = [];
  let groundDraped = false;
  let hasTerrainRelief = false;

  if (cornerRays.length === 4) {
    if (sweepToGround && maxGroundLengthM !== null) {
      const clipped = computeTerrainSweepWorldEnu(
        originWorld,
        cornerRays,
        boresightHoriz,
        maxGroundLengthM,
        surfaceZAt,
      );
      hasTerrainRelief = clipped.hasTerrainRelief;
      groundDraped = hasZRelief(clipped.groundFootprint);
      rayEnds = clipped.rayEnds.map((pt) => toWorldCartesian(Cesium, geoOrigin, pt));
      base = rayEnds;
      faces = clipped.faces.map((face) => face.map((pt) => toWorldCartesian(Cesium, geoOrigin, pt)));
      groundFootprint = clipped.groundFootprint.map((pt) => toWorldCartesian(Cesium, geoOrigin, pt));
      farCap = clipped.farCap.map((pt) => toWorldCartesian(Cesium, geoOrigin, pt));
    } else {
      const dist =
        maxGroundLengthM === null ? Math.max(1.2, Math.min(4.5, Math.abs(waypoint.z) * 0.035)) : airborneLengthM;
      base = cornerRays.map((ray) =>
        toCartesian(Cesium, geoOrigin, baseGroundElevation, {
          x: originEnu.x + ray.x * dist,
          y: originEnu.y + ray.y * dist,
          z: Math.max(0.5, originEnu.z + ray.z * dist),
        }),
      );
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
    const endWorld = sweepToGround
      ? hasTerrainRelief
        ? intersectRayWithTerrain(originWorld, centerRay, boresightHoriz, maxGroundLengthM, surfaceZAt).point
        : clipRayEndpoint(
            originWorld,
            centerRay,
            boresightHoriz,
            surfaceZAt(originWorld.x, originWorld.y),
            maxGroundLengthM,
          )
      : {
          x: originWorld.x + centerRay.x * airborneLengthM,
          y: originWorld.y + centerRay.y * airborneLengthM,
          z: Math.max(baseGroundElevation + 0.5, originWorld.z + centerRay.z * airborneLengthM),
        };
    const dx = endWorld.x - originWorld.x;
    const dy = endWorld.y - originWorld.y;
    const dz = endWorld.z - originWorld.z;
    const segLen = Math.hypot(dx, dy, dz);
    const arrowLen = Math.min(18, segLen * 0.22);
    const splitT = segLen > 0.5 ? Math.max(0.5, 1 - arrowLen / segLen) : 0.8;
    centerAxisStart = toWorldCartesian(Cesium, geoOrigin, {
      x: originWorld.x + dx * splitT,
      y: originWorld.y + dy * splitT,
      z: originWorld.z + dz * splitT,
    });
    centerAxisEnd = toWorldCartesian(Cesium, geoOrigin, endWorld);
  }

  return {
    origin,
    base,
    rayEnds,
    rays: rayEnds.flatMap((c) => [origin, c]),
    faces,
    groundFootprint,
    groundDraped,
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
    const baseGroundElevation = missionWaypointGroundElevation(viewer, Cesium, mission, geoOrigin, waypoint);
    const surfaceZAt = (x: number, y: number) =>
      missionGroundElevation(viewer, Cesium, mission, geoOrigin, { x, y }) + MOCK_FOOTPRINT_RENDER_LIFT_M;
    const { centerRay, boresightHoriz, cornerRays } = resolveCameraRaysEnu(forward, gimbalAngles, beamFov);
    const originWorld: Enu3D = { x: waypoint.x, y: waypoint.y, z: baseGroundElevation + waypoint.z };
    const beamLengthM = Math.max(100, Math.min(420, Math.max(waypoint.z, 25) * 3.5));
    const areaHasRelief =
      Math.abs(surfaceZAt(waypoint.x, waypoint.y) - (baseGroundElevation + MOCK_FOOTPRINT_RENDER_LIFT_M)) > 0.1;
    const terrainFp = showCameraFootprint
      ? projectTerrainFootprintLoop(originWorld, cornerRays, boresightHoriz, beamLengthM, surfaceZAt)
      : null;
    const useTerrainFp = Boolean(terrainFp && (terrainFp.hasRelief || areaHasRelief));
    const footprintGround =
      useTerrainFp && terrainFp
        ? terrainFp.loop.map((pt) => toWorldCartesian(Cesium, geoOrigin, pt))
        : !areaHasRelief && footprintEnu
          ? footprintEnu.map((point) =>
              toCartesian(Cesium, geoOrigin, baseGroundElevation, { ...point, z: MOCK_FOOTPRINT_RENDER_LIFT_M }),
            )
          : null;
    const footprintDraped = Boolean(useTerrainFp && terrainFp?.hasRelief);

    const beamCtx: BeamBuildCtx = {
      Cesium,
      geoOrigin,
      baseGroundElevation,
      surfaceZAt,
      waypoint,
      centerRay,
      boresightHoriz,
      cornerRays,
    };

    if (selectedCapture) {
      const beam = buildBeamGeometry(beamCtx, beamLengthM, beamLengthM);
      const beamColor = Cesium.Color.fromCssColorString("#25d885");
      if (beam.rayEnds.length === 4) {
        if (beam.groundFootprint.length >= 3) {
          addFootprintEntity(
            viewer,
            Cesium,
            `ms-photo-hover-footprint-${waypoint.id}`,
            `ms-photo-hover-footprint-outline-${waypoint.id}`,
            beam.groundFootprint,
            beamColor.withAlpha(0.28),
            beamColor.withAlpha(0.92),
            true,
            beam.groundDraped,
          );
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
      const compact = buildBeamGeometry(beamCtx, null);
      const expanded = buildBeamGeometry(beamCtx, beamLengthM, beamLengthM);
      if (expanded.groundFootprint.length >= 3) {
        const hoverColor = Cesium.Color.fromCssColorString("#25d885");
        addFootprintEntity(
          viewer,
          Cesium,
          `ms-photo-hover-footprint-${waypoint.id}`,
          `ms-photo-hover-footprint-outline-${waypoint.id}`,
          expanded.groundFootprint,
          hoverColor.withAlpha(0.32),
          hoverColor.withAlpha(0.92),
          false,
          expanded.groundDraped,
        );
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
    addFootprintEntity(
      viewer,
      Cesium,
      `ms-camera-footprint-${waypoint.id}`,
      `ms-camera-footprint-outline-${waypoint.id}`,
      footprintGround,
      Cesium.Color.fromCssColorString("#25d885").withAlpha(Math.max(0, Math.min(100, footprintOpacity)) / 100),
      Cesium.Color.fromCssColorString("#16a96c"),
      true,
      footprintDraped,
    );
  }
  return frustumGeomMap;
}
