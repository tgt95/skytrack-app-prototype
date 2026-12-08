import { DEFAULT_RECON_FLIGHT_SETTINGS, MOCK_RECON_CAMERA_PROFILE } from './mission-types'

export interface ReconCameraProfile {
  sensorWidthMm: number
  sensorHeightMm?: number
  focalLengthMm: number
  resolutionWidthPx?: number
  resolutionHeightPx?: number
}

export interface ResolvedReconCameraSpec {
  sensorWidthMm: number
  sensorHeightMm: number
  focalLengthMm: number
  resolutionWidthPx: number
}

function positiveOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback
}

/** Normalize an optional drone camera profile onto Recon summary/scan inputs. */
export function resolveReconCameraSpec(cameraProfile?: ReconCameraProfile): ResolvedReconCameraSpec {
  const sensorWidthMm = positiveOr(cameraProfile?.sensorWidthMm, MOCK_RECON_CAMERA_PROFILE.sensorWidthMm)
  const sensorHeightMm = positiveOr(cameraProfile?.sensorHeightMm, sensorWidthMm)
  const focalLengthMm = positiveOr(cameraProfile?.focalLengthMm, MOCK_RECON_CAMERA_PROFILE.focalLengthMm)
  const resolutionWidthPx = positiveOr(
    cameraProfile?.resolutionWidthPx,
    MOCK_RECON_CAMERA_PROFILE.resolutionWidthPx,
  )
  return { sensorWidthMm, sensorHeightMm, focalLengthMm, resolutionWidthPx }
}

/** Nominal nadir ground swath from camera profile (`width` cross-track, `height` along-track). */
export function getMockReconNadirFootprintM(
  altitudeM: number,
  cameraProfile?: ReconCameraProfile,
  axis: 'width' | 'height' = 'width',
): number {
  const safeAltitudeM = Number.isFinite(altitudeM)
    ? Math.max(1, altitudeM)
    : DEFAULT_RECON_FLIGHT_SETTINGS.altitudeM
  const cam = resolveReconCameraSpec(cameraProfile)
  const sensorMm = axis === 'height' ? cam.sensorHeightMm : cam.sensorWidthMm
  return (safeAltitudeM * sensorMm) / cam.focalLengthMm
}

/** Ground-sample-distance estimate for the resolved camera profile (cm/px at nadir). */
export function getMockReconGsdCmPerPx(
  altitudeM: number,
  cameraProfile?: ReconCameraProfile,
): number {
  const safeAltitudeM = Number.isFinite(altitudeM)
    ? Math.max(1, altitudeM)
    : DEFAULT_RECON_FLIGHT_SETTINGS.altitudeM
  const cam = resolveReconCameraSpec(cameraProfile)
  return (safeAltitudeM * 100 * cam.sensorWidthMm) / (cam.focalLengthMm * cam.resolutionWidthPx)
}

export function computeReconTanHalfFov(cameraProfile?: ReconCameraProfile) {
  const cam = resolveReconCameraSpec(cameraProfile)
  return {
    tanHalfHfov: cam.sensorWidthMm / (2 * cam.focalLengthMm),
    tanHalfVfov: cam.sensorHeightMm / (2 * cam.focalLengthMm),
  }
}
