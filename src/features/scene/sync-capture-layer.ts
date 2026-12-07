import type { Viewer } from 'cesium'
import { getEffectiveGimbalAnglesByAction, getMissionRouteWaypoints, getMissionRoutes, getMockCameraRayEnu, getMockReconPreviewRangeM, missionOrigin, MOCK_RECON_CAMERA_PROFILE, projectMockReconFootprintToGround, type StudioMission } from '@/domain/mission-model'
import { MOCK_FOOTPRINT_RENDER_LIFT_M, enuToLngLat } from './mission-scene-helpers'
import { resolveCaptureGimbalAngles } from './resolve-capture-gimbal-angles'
import { removeSceneEntitiesInLayer } from './scene-entity-ownership'

type CesiumNS = typeof import('cesium')

function getGimbalPreviewRangeM(altitudeM: number): number {
  return getMockReconPreviewRangeM(altitudeM)
}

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
  showPhotoMarkers: boolean
  showCameraFootprint: boolean
  footprintOpacity: number
}

/** Rebuilds photo frustums and ground footprints in the capture layer. */
export function syncCaptureEntities({ viewer, Cesium, mission, focusedPhotoWaypointId, showPhotoMarkers, showCameraFootprint, footprintOpacity }: SyncCaptureEntitiesParams): Map<string, FrustumGeometry> {
  const geoOrigin = missionOrigin(mission)
  const frustumGeomMap = new Map<string, FrustumGeometry>()
  const gimbalAnglesByAction = getEffectiveGimbalAnglesByAction(mission)
  removeSceneEntitiesInLayer(viewer.entities, 'capture')
    const routes = getMissionRoutes(mission)
    for (const waypoint of mission.waypoints) {
      const photos = waypoint.actions.filter((action) => action.kind === 'photo')
      if (photos.length === 0) continue
      const geo = enuToLngLat(waypoint.x, waypoint.y, geoOrigin)
      const cameraOrigin = Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, waypoint.z)
      const routeId = waypoint.routeId ?? routes[0]?.id
      const photoWaypoints = waypoint.generatedByArea
        ? mission.waypoints.filter((item) => item.generatedByArea === waypoint.generatedByArea).sort((a, b) => a.seq - b.seq)
        : getMissionRouteWaypoints(mission, routeId ?? '')
      const index = photoWaypoints.findIndex((item) => item.id === waypoint.id)
      const next = photoWaypoints[index + 1]
      const prior = photoWaypoints[index - 1]
      const dx = next ? next.x - waypoint.x : prior ? waypoint.x - prior.x : 0
      const dy = next ? next.y - waypoint.y : prior ? waypoint.y - prior.y : 1
      const length = Math.max(0.001, Math.hypot(dx, dy))
      const forwardX = dx / length
      const forwardY = dy / length
      const gimbalAngles = resolveCaptureGimbalAngles(
        mission,
        waypoint,
        photos[0].id,
        gimbalAnglesByAction
      )
      const pitchDeg = gimbalAngles.pitch
      const selectedPhoto = focusedPhotoWaypointId === waypoint.id
      const showThisPhotoMarker = showPhotoMarkers
        && (focusedPhotoWaypointId === null || selectedPhoto)
      const footprintEnu = projectMockReconFootprintToGround(
        waypoint,
        { x: forwardX, y: forwardY },
        pitchDeg,
        MOCK_FOOTPRINT_RENDER_LIFT_M,
        { rollDeg: gimbalAngles.roll, yawDeg: gimbalAngles.yaw }
      )
      const footprintGround = footprintEnu?.map((point) => {
        const ground = enuToLngLat(point.x, point.y, geoOrigin)
        // Match the selected-photo projection while lifting it clear of the ground.
        return Cesium.Cartesian3.fromDegrees(ground.lng, ground.lat, MOCK_FOOTPRINT_RENDER_LIFT_M)
      }) ?? null
      if (showThisPhotoMarker && selectedPhoto) {
        const boresight = getMockCameraRayEnu(
          { x: forwardX, y: forwardY },
          gimbalAngles.pitch,
          0,
          0,
          { rollDeg: gimbalAngles.roll, yawDeg: gimbalAngles.yaw },
        )
        if (!boresight) continue
        const maximumAxisRangeM = getGimbalPreviewRangeM(waypoint.z)
        const groundIntersectionM = boresight.z < -0.01
          ? Math.max(0, waypoint.z - MOCK_FOOTPRINT_RENDER_LIFT_M) / -boresight.z
          : maximumAxisRangeM
        const axisRangeM = Math.min(maximumAxisRangeM, groundIntersectionM)
        const axisEnd = enuToLngLat(
          waypoint.x + boresight.x * axisRangeM,
          waypoint.y + boresight.y * axisRangeM,
          geoOrigin,
        )
        const axisEndHeightM = Math.max(
          MOCK_FOOTPRINT_RENDER_LIFT_M,
          waypoint.z + boresight.z * axisRangeM,
        )
        const center = Cesium.Cartesian3.fromDegrees(axisEnd.lng, axisEnd.lat, axisEndHeightM)
        const axisColor = Cesium.Color.fromCssColorString('#25d885').withAlpha(0.9)
        viewer.entities.add({
          id: `ms-photo-footprint-axis-${waypoint.id}`,
          polyline: {
            positions: [cameraOrigin, center],
            width: 2,
            material: new Cesium.PolylineDashMaterialProperty({
              color: axisColor,
              dashLength: 12,
            }),
            arcType: Cesium.ArcType.NONE,
          },
        })
        const arrowStart = Cesium.Cartesian3.lerp(
          cameraOrigin,
          center,
          0.78,
          new Cesium.Cartesian3(),
        )
        viewer.entities.add({
          id: `ms-photo-footprint-axis-arrow-${waypoint.id}`,
          polyline: {
            positions: [arrowStart, center],
            width: 10,
            material: new Cesium.PolylineArrowMaterialProperty(axisColor),
            arcType: Cesium.ArcType.NONE,
          },
        })
      }
      if (showThisPhotoMarker && footprintGround) {
        // Keep the ground footprint visually distinct from the red frustum.
        const hoverColor = Cesium.Color.fromCssColorString('#25d885')
        viewer.entities.add({
          id: `ms-photo-hover-footprint-${waypoint.id}`,
          show: selectedPhoto,
          polygon: {
            hierarchy: new Cesium.PolygonHierarchy(footprintGround),
            perPositionHeight: true,
            material: hoverColor.withAlpha(0.32),
            outline: true,
            outlineColor: hoverColor.withAlpha(0.92)
          }
        })
      }
      if (showThisPhotoMarker) {
        /* Render the camera beam even when its rays reach the ground. The end
           plane and ground polygon both use the same camera-ray transform, so
           their corners stay perpendicular to and centered on the boresight. */
        const buildFrustum = (range: number) => {
          const origin = Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, waypoint.z)
          const halfImageSlope = MOCK_RECON_CAMERA_PROFILE.sensorWidthMm / (2 * MOCK_RECON_CAMERA_PROFILE.focalLengthMm)
          const corners = [
            { right: -1, up: -1 },
            { right: 1, up: -1 },
            { right: 1, up: 1 },
            { right: -1, up: 1 },
          ] as const
          const base: import('cesium').Cartesian3[] = []
          for (const corner of corners) {
            const ray = getMockCameraRayEnu(
              { x: forwardX, y: forwardY },
              pitchDeg,
              corner.right * halfImageSlope,
              corner.up * halfImageSlope,
              { rollDeg: gimbalAngles.roll, yawDeg: gimbalAngles.yaw },
            )
            if (!ray) continue
            const groundHit = ray.z < -0.01
              ? Math.max(0, waypoint.z - MOCK_FOOTPRINT_RENDER_LIFT_M) / -ray.z
              : range
            // Downward rays must reach the ground footprint even when its
            // distance exceeds the preview cap. The cap only bounds rays that
            // do not intersect the reference ground (level or sky-facing).
            const rayDistance = ray.z < -0.01 ? groundHit : range
            const position = enuToLngLat(
              waypoint.x + ray.x * rayDistance,
              waypoint.y + ray.y * rayDistance,
              geoOrigin,
            )
            const heightM = Math.max(
              MOCK_FOOTPRINT_RENDER_LIFT_M,
              waypoint.z + ray.z * rayDistance,
            )
            base.push(Cesium.Cartesian3.fromDegrees(position.lng, position.lat, heightM))
          }
          const rays = base.flatMap((corner) => [origin, corner])
          return { origin, base, rays }
        }
        const compactDepth = Math.max(1.2, Math.min(4.5, Math.abs(waypoint.z) * 0.035))
        // Keep camera volume from implying sky rays hit the ground. Selected
        // captures keep a bounded 3D beam whether its rays meet ground or sky.
        const selectedFrustumRangeM = getGimbalPreviewRangeM(waypoint.z)
        const compact = buildFrustum(selectedPhoto ? selectedFrustumRangeM : compactDepth)
        const expanded = buildFrustum(selectedPhoto
          ? selectedFrustumRangeM
          : Math.max(6, Math.min(24, Math.abs(waypoint.z) * 0.16)))
        const facesFor = (base: import('cesium').Cartesian3[]) =>
          base.map((corner, face) => [compact.origin, corner, base[(face + 1) % base.length]])
        const compactFaces = facesFor(compact.base)
        const expandedFaces = facesFor(expanded.base)
        frustumGeomMap.set(waypoint.id, {
          compactBase: compact.base,
          expandedBase: expanded.base,
          compactRays: compact.rays,
          expandedRays: expanded.rays,
          compactFaces,
          expandedFaces
        })
        const frustumColor = Cesium.Color.fromCssColorString(
          selectedPhoto ? '#ea4335' : '#68d7e2',
        ).withAlpha(0.92)
        viewer.entities.add({
          id: `ms-photo-base-${waypoint.id}`,
          polyline: {
            positions: [...compact.base, compact.base[0]],
            width: 1.8,
            material: frustumColor,
            arcType: Cesium.ArcType.NONE
          }
        })
        viewer.entities.add({
          id: `ms-photo-rays-${waypoint.id}`,
          polyline: {
            positions: compact.rays,
            width: 1.8,
            material: frustumColor,
            arcType: Cesium.ArcType.NONE
          }
        })
        for (let face = 0; face < 4; face += 1) {
          viewer.entities.add({
            id: `ms-photo-face-${waypoint.id}-${face}`,
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy(compactFaces[face]),
              perPositionHeight: true,
              material: frustumColor.withAlpha(0.16)
            }
          })
        }
      }
      if (showThisPhotoMarker && selectedPhoto && footprintGround) {
        const red = Cesium.Color.fromCssColorString('#ea4335').withAlpha(0.96)
        viewer.entities.add({
          id: `ms-photo-focus-ground-${waypoint.id}`,
          polyline: {
            positions: [...footprintGround, footprintGround[0]],
            width: 2.4,
            material: red,
            arcType: Cesium.ArcType.NONE
          }
        })
      }
      if (!showCameraFootprint || !footprintGround) continue
      viewer.entities.add({
        id: `ms-camera-footprint-${waypoint.id}`,
        polygon: {
          hierarchy: new Cesium.PolygonHierarchy(footprintGround),
          perPositionHeight: true,
          material: Cesium.Color.fromCssColorString('#25d885').withAlpha(Math.max(0, Math.min(100, footprintOpacity)) / 100),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString('#16a96c')
        }
      })
    }
  return frustumGeomMap
}
