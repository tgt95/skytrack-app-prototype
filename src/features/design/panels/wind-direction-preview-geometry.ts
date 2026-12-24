import type { CameraViewBasis } from "@/shared/camera-view-basis";

export const CENTER = { x: 160, y: 104 };
export const SPHERE_RADIUS = 86;
export const HORIZON_RADIUS_Y = 29;
export const SHOW_COORDINATE_AXES = false;
export const SHOW_WIND_ANGLE_FACE = true;
export const WIND_ARROW_COUNT = 3;

const sinTilt = HORIZON_RADIUS_Y / SPHERE_RADIUS;
const cosTilt = Math.sqrt(1 - sinTilt ** 2);
export const DEFAULT_WIND_CAMERA: CameraViewBasis = {
  right: [0, 1, 0],
  up: [-sinTilt, 0, cosTilt],
  toward: [cosTilt, 0, sinTilt],
};

export function createWindPreviewProjection(camera: CameraViewBasis = DEFAULT_WIND_CAMERA) {
  function project(east: number, north: number, up: number, scale = 1) {
    return {
      x: CENTER.x + SPHERE_RADIUS * scale * (east * camera.right[0] + north * camera.right[1] + up * camera.right[2]),
      y: CENTER.y - SPHERE_RADIUS * scale * (east * camera.up[0] + north * camera.up[1] + up * camera.up[2]),
    };
  }

  function pointAtElevation(bearingDeg: number, elevationRad: number, radialScale = 1) {
    const bearing = (bearingDeg * Math.PI) / 180;
    const horizontal = Math.cos(elevationRad);
    return project(horizontal * Math.sin(bearing), horizontal * Math.cos(bearing), Math.sin(elevationRad), radialScale);
  }

  function pointAtCompassBearing(bearingDeg: number, radialScale = 1) {
    return pointAtElevation(bearingDeg, 0, radialScale);
  }

  function projectWindAngleFace(bearingDeg: number) {
    return Array.from({ length: 65 }, (_, index) => pointAtElevation(bearingDeg, (index / 64) * Math.PI * 2));
  }

  function sectorPath(points: { x: number; y: number }[]) {
    return `M${CENTER.x},${CENTER.y} ${points.map((point) => `L${point.x},${point.y}`).join(" ")} Z`;
  }

  type Vector3 = { east: number; north: number; up: number };
  const viewDepth = ({ east, north, up }: Vector3) =>
    east * camera.toward[0] + north * camera.toward[1] + up * camera.toward[2];
  const sphereVector = (bearing: number, elevation: number): Vector3 => ({
    east: Math.sin(bearing) * Math.cos(elevation),
    north: Math.cos(bearing) * Math.cos(elevation),
    up: Math.sin(elevation),
  });
  const projectVector = (point: Vector3) => project(point.east, point.north, point.up);

  // Cull back faces in 3D before projection. One compound fill avoids transparent
  // face overlaps and triangle seams; outlines contain visible physical edges only.
  function projectWindAngleVolume(bearings: readonly number[], elevationRad: number) {
    const first = bearings[0];
    const last = bearings[bearings.length - 1];
    if (first === undefined || last === undefined || first === last || Math.abs(elevationRad) < 1e-10) return null;
    const angles = bearings.map((bearing) => (bearing * Math.PI) / 180);
    const start = (first * Math.PI) / 180;
    const end = (last * Math.PI) / 180;
    const direction = Math.sign(end - start);
    const sign = Math.sign(elevationRad);
    const steps = Math.max(1, Math.ceil((Math.abs(elevationRad) * 180) / Math.PI / 4));
    const origin: Vector3 = { east: 0, north: 0, up: 0 };
    const startNormal: Vector3 = { east: -direction * Math.cos(start), north: direction * Math.sin(start), up: 0 };
    const endNormal: Vector3 = { east: direction * Math.cos(end), north: -direction * Math.sin(end), up: 0 };
    const capNormal = (bearing: number): Vector3 => ({
      east: -sign * Math.sin(elevationRad) * Math.sin(bearing),
      north: -sign * Math.sin(elevationRad) * Math.cos(bearing),
      up: sign * Math.cos(elevationRad),
    });
    const triangles: string[] = [];
    const addTriangle = (a: Vector3, b: Vector3, c: Vector3, normal: Vector3) => {
      if (viewDepth(normal) <= 1e-10) return;
      const points = [a, b, c].map(projectVector);
      const [p, q, r] = points;
      if (!p || !q || !r) return;
      const area = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
      if (Math.abs(area) < 1e-10) return;
      if (area < 0) points.reverse();
      triangles.push(`${points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`).join(" ")} Z`);
    };
    const fullTurn = Math.abs(end - start) >= Math.PI * 2 - 1e-10;
    for (let i = 0; i < angles.length - 1; i++) {
      const a = angles[i];
      const b = angles[i + 1];
      if (a === undefined || b === undefined) continue;
      const middle = (a + b) / 2;
      addTriangle(origin, sphereVector(a, 0), sphereVector(b, 0), { east: 0, north: 0, up: -sign });
      addTriangle(origin, sphereVector(a, elevationRad), sphereVector(b, elevationRad), capNormal(middle));
      for (let j = 0; j < steps; j++) {
        const low = (elevationRad * j) / steps;
        const high = (elevationRad * (j + 1)) / steps;
        const normal = sphereVector(middle, (low + high) / 2);
        const p = sphereVector(a, low),
          q = sphereVector(b, low);
        const r = sphereVector(b, high),
          t = sphereVector(a, high);
        addTriangle(p, q, r, normal);
        addTriangle(p, r, t, normal);
      }
    }
    if (!fullTurn) {
      for (let j = 0; j < steps; j++) {
        const low = (elevationRad * j) / steps;
        const high = (elevationRad * (j + 1)) / steps;
        addTriangle(origin, sphereVector(start, low), sphereVector(start, high), startNormal);
        addTriangle(origin, sphereVector(end, low), sphereVector(end, high), endNormal);
      }
    }
    const outlines: string[] = [];
    const edge = (a: Vector3, b: Vector3, visible: boolean) => {
      if (!visible) return;
      const p = projectVector(a),
        q = projectVector(b);
      outlines.push(`M${p.x},${p.y} L${q.x},${q.y}`);
    };
    // Lower latitude rim. A back-facing adjacent pair contributes no edge.
    for (let i = 0; i < angles.length - 1; i++) {
      const a = angles[i],
        b = angles[i + 1];
      if (a === undefined || b === undefined) continue;
      const middle = (a + b) / 2;
      edge(
        sphereVector(a, elevationRad),
        sphereVector(b, elevationRad),
        viewDepth(sphereVector(middle, elevationRad)) > 1e-10 || viewDepth(capNormal(middle)) > 1e-10,
      );
    }
    if (!fullTurn) {
      for (const [bearing, normal] of [
        [start, startNormal],
        [end, endNormal],
      ] as const) {
        for (let j = 0; j < steps; j++) {
          const low = (elevationRad * j) / steps,
            high = (elevationRad * (j + 1)) / steps;
          edge(
            sphereVector(bearing, low),
            sphereVector(bearing, high),
            viewDepth(normal) > 1e-10 || viewDepth(sphereVector(bearing, (low + high) / 2)) > 1e-10,
          );
        }
        edge(
          origin,
          sphereVector(bearing, elevationRad),
          viewDepth(normal) > 1e-10 || viewDepth(capNormal(bearing)) > 1e-10,
        );
      }
    }
    return { surface: triangles.join(" "), outline: outlines.join(" ") };
  }

  return { project, pointAtElevation, pointAtCompassBearing, projectWindAngleFace, projectWindAngleVolume, sectorPath };
}

export const {
  project,
  pointAtElevation,
  pointAtCompassBearing,
  projectWindAngleFace,
  projectWindAngleVolume,
  sectorPath,
} = createWindPreviewProjection();

export function pointAlongPolyline(points: { x: number; y: number }[], progress: number) {
  if (points.length === 0) return null;
  const segments = points.slice(1).flatMap((point, index) => {
    const start = points[index];
    if (!start) return [];
    const dx = point.x - start.x;
    const dy = point.y - start.y;
    return [{ start, dx, dy, length: Math.hypot(dx, dy) }];
  });
  if (segments.length === 0) {
    const point = points[0];
    return point ? { x: point.x, y: point.y, angle: 0 } : null;
  }
  const totalLength = segments.reduce((sum, segment) => sum + segment.length, 0);
  let distance = Math.min(1, Math.max(0, progress)) * totalLength;

  for (const segment of segments) {
    if (distance <= segment.length) {
      const ratio = segment.length ? distance / segment.length : 0;
      return {
        x: segment.start.x + segment.dx * ratio,
        y: segment.start.y + segment.dy * ratio,
        angle: (Math.atan2(segment.dy, segment.dx) * 180) / Math.PI,
      };
    }
    distance -= segment.length;
  }

  const last = points[points.length - 1];
  if (!last) return null;
  return { x: last.x, y: last.y, angle: 0 };
}
