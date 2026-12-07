import type { Viewer } from 'cesium'
import {
  getEffectiveGimbalAnglesByAction,
  getMissionRouteWaypoints,
  getMissionRoutes,
  getMockCameraRayEnu,
  missionOrigin,
  MOCK_RECON_CAMERA_PROFILE,
  projectMockReconFootprintToGround,
  type EnuPoint,
  type GimbalAngles,
  type StudioMission,
  type Waypoint,
} from '@/domain/mission-model'
import { MOCK_FOOTPRINT_RENDER_LIFT_M, enuToLngLat } from './mission-scene-helpers'
import {
  resolveCaptureGimbalAngles,
  resolveWaypointPreviewGimbalAngles,
} from './resolve-capture-gimbal-angles'
import { removeSceneEntitiesInLayer } from './scene-entity-ownership'

type CesiumNS = typeof import('cesium')
export type FrustumGeometry = {
  compactBase: import('cesium').Cartesian3[]
  expandedBase: import('cesium').Cartesian3[]
  compactRays: import('cesium').Cartesian3[]
  expandedRays: import('cesium').Cartesian3[]
  compactFaces: import('cesium').Cartesian3[][]
  expandedFaces: import('cesium').Cartesian3[][]
}

interface SyncCaptureEntitiesParams {
  viewer: Viewer
  Cesium: CesiumNS
  mission: StudioMission
  focusedPhotoWaypointId: string | null
  selectedWaypointId?: string | null
  showPhotoMarkers: boolean
  showCameraFootprint: boolean
  footprintOpacity: number
}

const IMAGE_CORNERS = [
  { right: -1, imageUp: -1 },
  { right: 1, imageUp: -1 },
  { right: 1, imageUp: 1 },
  { right: -1, imageUp: 1 },
] as const

/** Minimum downward boresight Z-component (~-3 deg pitch) to sweep beam onto ground surface. */
const SURFACE_SWEEP_MIN_DOWNWARD = 0.05

function projectRayToSurface(
  ray: { x: number; y: number; z: number },
  waypoint: Pick<Waypoint, 'x' | 'y' | 'z'>,
  forward: EnuPoint,
  groundZ: number,
  maxGroundLengthM: number,
) {
  if (ray.z < -0.02 && waypoint.z > groundZ) {
    const groundDist = (waypoint.z - groundZ) / -ray.z
    if (groundDist <= maxGroundLengthM) {
      return {
        x: waypoint.x + ray.x * groundDist,
        y: waypoint.y + ray.y * groundDist,
        z: groundZ,
      }
    }
  }
  const horizLen = Math.hypot(ray.x, ray.y)
  const hx = horizLen > 1e-4 ? ray.x / horizLen : forward.x
  const hy = horizLen > 1e-4 ? ray.y / horizLen : forward.y
  return {
    x: waypoint.x + hx * maxGroundLengthM,
    y: waypoint.y + hy * maxGroundLengthM,
    z: groundZ,
  }
}

function buildBeamGeometry(
  Cesium: CesiumNS,
  geoOrigin: ReturnType<typeof missionOrigin>,
  waypoint: Waypoint,
  forward: EnuPoint,
  gimbalAngles: GimbalAngles,
  maxGroundLengthM: number | null,
  airborneLengthM = maxGroundLengthM ?? 2.4,
) {
  const geo = enuToLngLat(waypoint.x, waypoint.y, geoOrigin)
  const origin = Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, waypoint.z)
  const tanHalfFov =
    MOCK_RECON_CAMERA_PROFILE.sensorWidthMm /
    (2 * MOCK_RECON_CAMERA_PROFILE.focalLengthMm)
  const groundZ = MOCK_FOOTPRINT_RENDER_LIFT_M
  const gimbalRot = { rollDeg: gimbalAngles.roll, yawDeg: gimbalAngles.yaw }
  const centerRay = getMockCameraRayEnu(forward, gimbalAngles.pitch, 0, 0, gimbalRot)
  const sweepToGround =
    maxGroundLengthM !== null &&
    waypoint.z > groundZ &&
    centerRay !== null &&
    -centerRay.z >= SURFACE_SWEEP_MIN_DOWNWARD

  const base: import('cesium').Cartesian3[] = []
  for (const corner of IMAGE_CORNERS) {
    const ray = getMockCameraRayEnu(
      forward,
      gimbalAngles.pitch,
      corner.right * tanHalfFov,
      corner.imageUp * tanHalfFov,
      gimbalRot,
    )
    if (!ray) continue
    const endEnu = sweepToGround
      ? projectRayToSurface(ray, waypoint, forward, groundZ, maxGroundLengthM)
      : (() => {
          const dist =
            maxGroundLengthM === null
              ? Math.max(1.2, Math.min(4.5, Math.abs(waypoint.z) * 0.035))
              : airborneLengthM
          return {
            x: waypoint.x + ray.x * dist,
            y: waypoint.y + ray.y * dist,
            z: Math.max(0.5, waypoint.z + ray.z * dist),
          }
        })()
    const position = enuToLngLat(endEnu.x, endEnu.y, geoOrigin)
    base.push(Cesium.Cartesian3.fromDegrees(position.lng, position.lat, endEnu.z))
  }

  let centerAxisStart: import('cesium').Cartesian3 | null = null
  let centerAxisEnd: import('cesium').Cartesian3 | null = null
  if (centerRay && maxGroundLengthM !== null) {
    const endEnu = sweepToGround
      ? projectRayToSurface(centerRay, waypoint, forward, groundZ, maxGroundLengthM)
      : {
          x: waypoint.x + centerRay.x * airborneLengthM,
          y: waypoint.y + centerRay.y * airborneLengthM,
          z: Math.max(0.5, waypoint.z + centerRay.z * airborneLengthM),
        }
    const dx = endEnu.x - waypoint.x
    const dy = endEnu.y - waypoint.y
    const dz = endEnu.z - waypoint.z
    const segLen = Math.hypot(dx, dy, dz)
    const arrowLen = Math.min(18, segLen * 0.22)
    const splitT = segLen > 0.5 ? Math.max(0.5, 1 - arrowLen / segLen) : 0.8
    const splitGeo = enuToLngLat(
      waypoint.x + dx * splitT,
      waypoint.y + dy * splitT,
      geoOrigin,
    )
    const endGeo = enuToLngLat(endEnu.x, endEnu.y, geoOrigin)
    centerAxisStart = Cesium.Cartesian3.fromDegrees(
      splitGeo.lng,
      splitGeo.lat,
      waypoint.z + dz * splitT,
    )
    centerAxisEnd = Cesium.Cartesian3.fromDegrees(endGeo.lng, endGeo.lat, endEnu.z)
  }

  return {
    origin,
    base,
    rays: base.flatMap((corner) => [origin, corner]),
    faces: base.map((corner, face) => [
      origin,
      corner,
      base[(face + 1) % base.length],
    ]),
    allOnGround: sweepToGround,
    centerAxisStart,
    centerAxisEnd,
  }
}

/** Rebuilds photo frustums and ground footprints in the capture layer. */
export function syncCaptureEntities({
  viewer,
  Cesium,
  mission,
  focusedPhotoWaypointId,
  selectedWaypointId = null,
  showPhotoMarkers,
  showCameraFootprint,
  footprintOpacity,
}: SyncCaptureEntitiesParams): Map<string, FrustumGeometry> {
  const geoOrigin = missionOrigin(mission)
  const frustumGeomMap = new Map<string, FrustumGeometry>()
  const gimbalAnglesByAction = getEffectiveGimbalAnglesByAction(mission)
  removeSceneEntitiesInLayer(viewer.entities, 'capture')
  const routes = getMissionRoutes(mission)
  for (const waypoint of mission.waypoints) {
    const photos = waypoint.actions.filter((action) => action.kind === 'photo')
    const hasGimbalAction = waypoint.actions.some(
      (action) => action.kind === 'gimbal-angle',
    )
    const isSelectedGimbal =
      selectedWaypointId === waypoint.id && hasGimbalAction
    if (photos.length === 0 && !isSelectedGimbal) continue

    const routeId = waypoint.routeId ?? routes[0]?.id
    const routeWaypoints = waypoint.generatedByArea
      ? mission.waypoints
          .filter((item) => item.generatedByArea === waypoint.generatedByArea)
          .sort((a, b) => a.seq - b.seq)
      : getMissionRouteWaypoints(mission, routeId ?? '')
    const index = routeWaypoints.findIndex((item) => item.id === waypoint.id)
    const next = routeWaypoints[index + 1]
    const prior = routeWaypoints[index - 1]
    const dx = next ? next.x - waypoint.x : prior ? waypoint.x - prior.x : 0
    const dy = next ? next.y - waypoint.y : prior ? waypoint.y - prior.y : 1
    const length = Math.max(0.001, Math.hypot(dx, dy))
    const forward = { x: dx / length, y: dy / length }

    const gimbalAngles = isSelectedGimbal
      ? (resolveWaypointPreviewGimbalAngles(
          mission,
          waypoint,
          gimbalAnglesByAction,
        ) ?? { roll: 0, pitch: 0, yaw: 0 })
      : resolveCaptureGimbalAngles(
          mission,
          waypoint,
          photos[0].id,
          gimbalAnglesByAction,
        )
    const selectedCapture =
      isSelectedGimbal ||
      (showPhotoMarkers && focusedPhotoWaypointId === waypoint.id)
    const showThisPhotoMarker =
      photos.length > 0 &&
      showPhotoMarkers &&
      (focusedPhotoWaypointId === null || selectedCapture)
    const footprintEnu = projectMockReconFootprintToGround(
      waypoint,
      forward,
      gimbalAngles.pitch,
      0,
      { rollDeg: gimbalAngles.roll, yawDeg: gimbalAngles.yaw },
    )
    const footprintGround =
      footprintEnu?.map((point) => {
        const ground = enuToLngLat(point.x, point.y, geoOrigin)
        return Cesium.Cartesian3.fromDegrees(
          ground.lng,
          ground.lat,
          MOCK_FOOTPRINT_RENDER_LIFT_M,
        )
      }) ?? null

    if (showThisPhotoMarker && footprintGround && !selectedCapture) {
      const hoverColor = Cesium.Color.fromCssColorString('#25d885')
      viewer.entities.add({
        id: `ms-photo-hover-footprint-${waypoint.id}`,
        show: false,
        polygon: {
          hierarchy: new Cesium.PolygonHierarchy(footprintGround),
          perPositionHeight: true,
          material: hoverColor.withAlpha(0.32),
          outline: true,
          outlineColor: hoverColor.withAlpha(0.92),
        },
      })
    }

    if (selectedCapture) {
      const heightAboveGroundM = Math.max(
        1,
        waypoint.z - MOCK_FOOTPRINT_RENDER_LIFT_M,
      )
      const maxGroundLengthM = Math.max(
        150,
        Math.min(450, heightAboveGroundM * 6),
      )
      const airborneLengthM = Math.max(
        28,
        Math.min(130, Math.max(waypoint.z, 20) * 1.4),
      )
      const beam = buildBeamGeometry(
        Cesium,
        geoOrigin,
        waypoint,
        forward,
        gimbalAngles,
        maxGroundLengthM,
        airborneLengthM,
      )
      const beamColor = Cesium.Color.fromCssColorString('#25d885')
      if (beam.base.length === 4) {
        if (beam.allOnGround) {
          viewer.entities.add({
            id: `ms-photo-hover-footprint-${waypoint.id}`,
            show: true,
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy(beam.base),
              perPositionHeight: true,
              material: beamColor.withAlpha(0.28),
              outline: true,
              outlineColor: beamColor.withAlpha(0.92),
            },
          })
        } else {
          viewer.entities.add({
            id: `ms-photo-focus-ground-${waypoint.id}`,
            polyline: {
              positions: [...beam.base, beam.base[0]],
              width: 2.0,
              material: beamColor.withAlpha(0.92),
              arcType: Cesium.ArcType.NONE,
            },
          })
          viewer.entities.add({
            id: `ms-photo-focus-cap-${waypoint.id}`,
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy(beam.base),
              perPositionHeight: true,
              material: beamColor.withAlpha(0.1),
            },
          })
        }
        beam.base.forEach((corner, cornerIndex) => {
          viewer.entities.add({
            id: `ms-photo-focus-ray-${waypoint.id}-${cornerIndex}`,
            polyline: {
              positions: [beam.origin, corner],
              width: 2.0,
              material: beamColor.withAlpha(0.92),
              arcType: Cesium.ArcType.NONE,
            },
          })
          viewer.entities.add({
            id: `ms-photo-focus-face-${waypoint.id}-${cornerIndex}`,
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy(beam.faces[cornerIndex]),
              perPositionHeight: true,
              material: beamColor.withAlpha(0.22),
            },
          })
        })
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
          })
          viewer.entities.add({
            id: `ms-photo-focus-arrow-${waypoint.id}`,
            polyline: {
              positions: [beam.centerAxisStart, beam.centerAxisEnd],
              width: 10,
              material: new Cesium.PolylineArrowMaterialProperty(
                beamColor.withAlpha(0.98),
              ),
              arcType: Cesium.ArcType.NONE,
            },
          })
        }
      }
      frustumGeomMap.set(waypoint.id, {
        compactBase: [],
        expandedBase: [],
        compactRays: [],
        expandedRays: [],
        compactFaces: [],
        expandedFaces: [],
      })
    } else if (showThisPhotoMarker) {
      const compact = buildBeamGeometry(
        Cesium,
        geoOrigin,
        waypoint,
        forward,
        gimbalAngles,
        null,
      )
      const expanded = footprintGround
        ? {
            base: footprintGround,
            rays: footprintGround.flatMap((corner) => [compact.origin, corner]),
            faces: footprintGround.map((corner, face) => [
              compact.origin,
              corner,
              footprintGround[(face + 1) % footprintGround.length],
            ]),
          }
        : buildBeamGeometry(
            Cesium,
            geoOrigin,
            waypoint,
            forward,
            gimbalAngles,
            Math.max(6, Math.min(24, Math.abs(waypoint.z) * 0.16)),
          )
      frustumGeomMap.set(waypoint.id, {
        compactBase: compact.base,
        expandedBase: expanded.base,
        compactRays: compact.rays,
        expandedRays: expanded.rays,
        compactFaces: compact.faces,
        expandedFaces: expanded.faces,
      })
      const frustumColor = Cesium.Color.fromCssColorString('#68d7e2').withAlpha(0.92)
      viewer.entities.add({
        id: `ms-photo-base-${waypoint.id}`,
        polyline: {
          positions: [...compact.base, compact.base[0]],
          width: 1.8,
          material: frustumColor,
          arcType: Cesium.ArcType.NONE,
        },
      })
      viewer.entities.add({
        id: `ms-photo-rays-${waypoint.id}`,
        polyline: {
          positions: compact.rays,
          width: 1.8,
          material: frustumColor,
          arcType: Cesium.ArcType.NONE,
        },
      })
      for (let face = 0; face < 4; face += 1) {
        viewer.entities.add({
          id: `ms-photo-face-${waypoint.id}-${face}`,
          polygon: {
            hierarchy: new Cesium.PolygonHierarchy(compact.faces[face]),
            perPositionHeight: true,
            material: Cesium.Color.fromCssColorString('#68d7e2').withAlpha(0.16),
          },
        })
      }
    }

    if (!showCameraFootprint || !footprintGround || photos.length === 0) continue
    viewer.entities.add({
      id: `ms-camera-footprint-${waypoint.id}`,
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy(footprintGround),
        perPositionHeight: true,
        material: Cesium.Color.fromCssColorString('#25d885').withAlpha(
          Math.max(0, Math.min(100, footprintOpacity)) / 100,
        ),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#16a96c'),
      },
    })
  }
  return frustumGeomMap
}
