/** Orthonormal screen axes expressed in local East, North, Up coordinates. */
export interface CameraViewBasis {
  right: readonly [number, number, number];
  up: readonly [number, number, number];
  toward: readonly [number, number, number];
}

export interface CameraViewSource {
  getCameraViewBasis: () => CameraViewBasis | null;
  subscribeCameraViewChanged: (listener: () => void) => () => void;
}
