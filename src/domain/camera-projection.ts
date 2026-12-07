import { getMockReconPreviewRangeM } from './area-scan'
import { MOCK_RECON_CAMERA_PROFILE, type EnuPoint, type Waypoint } from './mission-types'

export interface CameraRayEnu {
  x: number
  y: number
  z: number
}

/** Transform a camera-local ray into mission ENU. Roll rotates the image
    plane around the optical axis before Pitch/Yaw. */
export function getMockCameraRayEnu(
  forwardDirection: EnuPoint,
  pitchDeg: number,
  imageRight = 0,
  imageUp = 0,
  gimbalRotation: { rollDeg?: number; yawDeg?: number } = {}
): CameraRayEnu | null {
  const rollDeg = gimbalRotation.rollDeg ?? 0
  const yawDeg = gimbalRotation.yawDeg ?? 0
  if (![forwardDirection.x, forwardDirection.y, pitchDeg, imageRight, imageUp, rollDeg, yawDeg].every(Number.isFinite)) return null

  const directionLength = Math.hypot(forwardDirection.x, forwardDirection.y)
  const forwardX = directionLength > 0.001 ? forwardDirection.x / directionLength : 0
  const forwardY = directionLength > 0.001 ? forwardDirection.y / directionLength : 1
  const rightX = forwardY
  const rightY = -forwardX
  const pitch = -pitchDeg * Math.PI / 180
  const roll = rollDeg * Math.PI / 180
  const yaw = yawDeg * Math.PI / 180
  const cosPitch = Math.cos(pitch)
  const sinPitch = Math.sin(pitch)
  const cosRoll = Math.cos(roll)
  const sinRoll = Math.sin(roll)
  const cosYaw = Math.cos(yaw)
  const sinYaw = Math.sin(yaw)
  const rolledRight = cosRoll * imageRight - sinRoll * imageUp
  const rolledUp = sinRoll * imageRight + cosRoll * imageUp
  const pitchedUp = cosPitch * rolledUp - sinPitch
  const pitchedForward = sinPitch * rolledUp + cosPitch
  const cameraRight = cosYaw * rolledRight + sinYaw * pitchedForward
  const cameraForward = -sinYaw * rolledRight + cosYaw * pitchedForward

  return {
    x: rightX * cameraRight + forwardX * cameraForward,
    y: rightY * cameraRight + forwardY * cameraForward,
    z: pitchedUp,
  }
}

/** Project the mock camera frame onto a flat reference plane. Negative Pitch
    points down; level/upward boresights have no ground footprint. */
export function projectMockReconFootprintToGround(
  waypoint: Pick<Waypoint, 'x' | 'y' | 'z'>,
  forwardDirection: EnuPoint,
  pitchDeg: number,
  groundElevationM = 0,
  gimbalRotation: { rollDeg?: number; yawDeg?: number } = {}
): EnuPoint[] | null {
  if (![waypoint.x, waypoint.y, waypoint.z, forwardDirection.x, forwardDirection.y, pitchDeg, groundElevationM].every(Number.isFinite)) return null
  const heightM = waypoint.z - groundElevationM
  if (heightM <= 0.1) return null

  const tanHalfFov = MOCK_RECON_CAMERA_PROFILE.sensorWidthMm / (2 * MOCK_RECON_CAMERA_PROFILE.focalLengthMm)
  const corners = [
    { right: -1, imageUp: 1 },
    { right: 1, imageUp: 1 },
    { right: 1, imageUp: -1 },
    { right: -1, imageUp: -1 }
  ] as const
  const minimumGroundRay = 0.01
  const maximumGroundRangeM = getMockReconPreviewRangeM(heightM)
  const centerRayDownward = Math.sin(-pitchDeg * Math.PI / 180)
  if (centerRayDownward <= minimumGroundRay) return null

  const rays: { x: number; y: number; downward: number }[] = []
  for (const corner of corners) {
    const ray = getMockCameraRayEnu(
      forwardDirection,
      pitchDeg,
      corner.right * tanHalfFov,
      corner.imageUp * tanHalfFov,
      gimbalRotation,
    )
    if (!ray) return null
    rays.push({ x: ray.x, y: ray.y, downward: -ray.z })
  }

  const clippedRays: typeof rays = []
  let previous = rays[rays.length - 1]
  for (const current of rays) {
    const previousInside = previous.downward >= minimumGroundRay
    const currentInside = current.downward >= minimumGroundRay
    if (previousInside !== currentInside) {
      const progress =
        (minimumGroundRay - previous.downward) /
        (current.downward - previous.downward)
      clippedRays.push({
        x: previous.x + (current.x - previous.x) * progress,
        y: previous.y + (current.y - previous.y) * progress,
        downward: minimumGroundRay,
      })
    }
    if (currentInside) clippedRays.push(current)
    previous = current
  }
  if (clippedRays.length < 3) return null

  return clippedRays.map((ray) => {
    const distance = Math.min(heightM / ray.downward, maximumGroundRangeM)
    return {
      x: waypoint.x + ray.x * distance,
      y: waypoint.y + ray.y * distance,
    }
  })
}
