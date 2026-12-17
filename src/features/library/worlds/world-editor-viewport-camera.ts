import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { UnitSystem } from "@/shared/measurement-units";
import { pickObjectSurface } from "./world-editor-viewport-bvh";

// Closest the orbit camera may approach its target or surface anchor (meters).
// The calibration scene spans tens of meters, so this allows close inspection
// while wheel and button zoom cannot fly inside the terrain mesh.
export const MIN_ORBIT_DISTANCE_M = 3;
export const MAX_ORBIT_DISTANCE_M = 1200;
const MIN_POLAR_ANGLE = 0.01;
const MAX_POLAR_ANGLE = Math.PI - 0.01;

export const WORLD_UP = new THREE.Vector3(0, 0, 1);
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _v1 = new THREE.Vector3();
const _right = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _qPitch = new THREE.Quaternion();
const _qYaw = new THREE.Quaternion();
const _q = new THREE.Quaternion();
const _box = new THREE.Box3();
const _boxCenter = new THREE.Vector3();
const _boxSize = new THREE.Vector3();
const _depthPlane = new THREE.Plane();

export function raycastGround(raycaster: THREE.Raycaster): THREE.Vector3 | null {
  const point = new THREE.Vector3();
  return raycaster.ray.intersectPlane(_groundPlane, point) ? point : null;
}

export function pickSurfaceAtNdc(loaded: THREE.Object3D, camera: THREE.PerspectiveCamera, ndc: THREE.Vector2) {
  camera.updateMatrixWorld();
  _raycaster.setFromCamera(ndc, camera);
  return pickObjectSurface(loaded, _raycaster.ray);
}

export function resolveOrbitPivot(
  loaded: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  pointerNdc: THREE.Vector2,
  fallbackTarget: THREE.Vector3,
): THREE.Vector3 {
  const direct = pickSurfaceAtNdc(loaded, camera, pointerNdc);
  if (direct) return direct;
  const samples: readonly [number, number][] = [
    [0, 0],
    [0.25, 0],
    [-0.25, 0],
    [0, 0.25],
    [0, -0.25],
  ];
  let nearest: THREE.Vector3 | null = null;
  let nearestScore = Number.POSITIVE_INFINITY;
  for (const [dx, dy] of samples) {
    _ndc.set(dx, dy);
    const hit = pickSurfaceAtNdc(loaded, camera, _ndc);
    if (!hit) continue;
    const score = dx * dx + dy * dy;
    if (score < nearestScore) {
      nearestScore = score;
      nearest = hit;
    }
  }
  return nearest ?? fallbackTarget.clone();
}

export function resolveZoomAnchor(
  loaded: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  ndc: THREE.Vector2,
  fallbackTarget: THREE.Vector3,
): THREE.Vector3 {
  const hit = pickSurfaceAtNdc(loaded, camera, ndc);
  if (hit) return hit;

  _raycaster.setFromCamera(ndc, camera);
  _box.setFromObject(loaded);
  if (_box.isEmpty()) {
    _boxCenter.copy(fallbackTarget);
    _boxSize.set(40, 40, 10);
  } else {
    _box.getCenter(_boxCenter);
    _box.getSize(_boxSize);
  }
  const maxGroundDist = Math.max(_boxSize.length() * 3, 150);
  const groundHit = raycastGround(_raycaster);
  if (groundHit && groundHit.distanceTo(_boxCenter) <= maxGroundDist) return groundHit;

  _forward.copy(fallbackTarget).sub(camera.position);
  if (_forward.lengthSq() < 1e-6) _forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
  _forward.normalize();
  _depthPlane.setFromNormalAndCoplanarPoint(_forward, _boxCenter);
  const planeHit = new THREE.Vector3();
  if (_raycaster.ray.intersectPlane(_depthPlane, planeHit)) {
    const dist = planeHit.distanceTo(camera.position);
    if (dist >= MIN_ORBIT_DISTANCE_M && dist <= MAX_ORBIT_DISTANCE_M) return planeHit;
  }

  const fallbackDist = THREE.MathUtils.clamp(
    camera.position.distanceTo(_boxCenter),
    MIN_ORBIT_DISTANCE_M,
    MAX_ORBIT_DISTANCE_M,
  );
  return _raycaster.ray.origin.clone().addScaledVector(_raycaster.ray.direction, fallbackDist);
}

// Keep controls.target strictly along the camera forward axis so OrbitControls.lookAt
// preserves the exact current camera orientation (0px jump) while updating target depth.
export function alignTargetAlongForward(
  loaded: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
) {
  _ndc.set(0, 0);
  const centerHit = pickSurfaceAtNdc(loaded, camera, _ndc);
  if (!centerHit) return;
  _forward.copy(controls.target).sub(camera.position);
  if (_forward.lengthSq() < 1e-8) return;
  _forward.normalize();
  const depth = THREE.MathUtils.clamp(
    _v1.copy(centerHit).sub(camera.position).dot(_forward),
    MIN_ORBIT_DISTANCE_M,
    MAX_ORBIT_DISTANCE_M,
  );
  controls.target.copy(camera.position).addScaledVector(_forward, depth);
}

export function stepCursorOrbit(
  stepTheta: number,
  stepPhi: number,
  pivot: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
) {
  camera.updateMatrixWorld();
  _v1.copy(camera.position).sub(target);
  const targetDist = _v1.length();
  if (targetDist <= 1e-6) return;

  const phi = Math.acos(THREE.MathUtils.clamp(_v1.z / targetDist, -1, 1));
  const nextPhi = THREE.MathUtils.clamp(phi + stepPhi, MIN_POLAR_ANGLE, MAX_POLAR_ANGLE);
  const appliedPhi = nextPhi - phi;

  _right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
  _qPitch.setFromAxisAngle(_right, appliedPhi);
  _qYaw.setFromAxisAngle(WORLD_UP, stepTheta);
  _q.copy(_qYaw).multiply(_qPitch);

  camera.position.sub(pivot).applyQuaternion(_q).add(pivot);
  target.sub(pivot).applyQuaternion(_q).add(pivot);

  if (nextPhi >= 0.02) {
    camera.up.copy(WORLD_UP);
  } else {
    camera.up.applyQuaternion(_qYaw).normalize();
  }
  camera.lookAt(target);
  camera.updateMatrixWorld();
}

export function applyZoomStep(
  factor: number,
  anchor: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
): boolean {
  const toAnchor = _v1.copy(anchor).sub(camera.position);
  const distance = toAnchor.length();
  if (distance <= 1e-5) return false;
  if (factor < 1 && distance <= MIN_ORBIT_DISTANCE_M) return false;

  const nextDistance = THREE.MathUtils.clamp(distance * factor, MIN_ORBIT_DISTANCE_M, MAX_ORBIT_DISTANCE_M);
  const ratio = 1 - nextDistance / distance;
  const shiftX = toAnchor.x * ratio;
  const shiftY = toAnchor.y * ratio;
  const shiftZ = toAnchor.z * ratio;

  _forward.copy(target).sub(camera.position);
  const hasForward = _forward.lengthSq() > 1e-8;
  if (hasForward) _forward.normalize();

  camera.position.x += shiftX;
  camera.position.y += shiftY;
  camera.position.z += shiftZ;
  target.x += shiftX;
  target.y += shiftY;
  target.z += shiftZ;

  if (hasForward) {
    const depth = THREE.MathUtils.clamp(
      _v1.copy(anchor).sub(camera.position).dot(_forward),
      MIN_ORBIT_DISTANCE_M,
      MAX_ORBIT_DISTANCE_M,
    );
    target.copy(camera.position).addScaledVector(_forward, depth);
  }
  camera.updateMatrixWorld();
  return true;
}

export function projectLocalPointToViewport(
  loaded: THREE.Object3D,
  point: { x: number; y: number; z: number },
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
): { x: number; y: number; visible: boolean } {
  loaded.updateMatrixWorld();
  _v1.set(point.x, point.y, point.z).applyMatrix4(loaded.matrixWorld).project(camera);
  const visible = _v1.z >= -1 && _v1.z <= 1 && width > 0 && height > 0;
  return {
    x: (_v1.x * 0.5 + 0.5) * width,
    y: (-_v1.y * 0.5 + 0.5) * height,
    visible,
  };
}

export type ViewportScaleReading = { meters: number; width: number };

export function computeViewportScaleReading(
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
  viewportHeightPx: number,
  unitSystem: UnitSystem,
): ViewportScaleReading | null {
  if (viewportHeightPx < 40) return null;
  const dist = Math.max(camera.position.distanceTo(target), 0.1);
  const metersPerPixel = (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / viewportHeightPx;
  const targetPixels = 100;
  const metersAtTarget = metersPerPixel * targetPixels;
  if (!Number.isFinite(metersAtTarget) || metersAtTarget <= 0) return null;
  const preferredTarget =
    unitSystem === "imperial" ? metersAtTarget / (metersAtTarget >= 1609.344 ? 1609.344 : 0.3048) : metersAtTarget;
  const magnitude = 10 ** Math.floor(Math.log10(preferredTarget));
  const normalized = preferredTarget / magnitude;
  const niceFactor = normalized >= 5 ? 5 : normalized >= 2 ? 2 : 1;
  const niceDisplay = niceFactor * magnitude;
  const niceMeters =
    unitSystem === "imperial" ? niceDisplay * (metersAtTarget >= 1609.344 ? 1609.344 : 0.3048) : niceDisplay;
  return {
    meters: niceMeters,
    width: Math.max(36, Math.min(200, (niceMeters / metersAtTarget) * targetPixels)),
  };
}
