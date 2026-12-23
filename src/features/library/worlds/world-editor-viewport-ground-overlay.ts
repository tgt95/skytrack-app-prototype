import * as THREE from "three";
import type { WorldVec3 } from "@/domain/world-management";

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _projected = new THREE.Vector3();

function addLine(group: THREE.Group, points: THREE.Vector3[], color: number, opacity = 1) {
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthTest: false }),
  );
  line.renderOrder = 1000;
  group.add(line);
}

function worldBounds(loaded: THREE.Object3D) {
  _box.setFromObject(loaded);
  if (_box.isEmpty()) {
    _box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(10, 10, 10));
  }
  return _box;
}

export function buildGroundIntersectionOverlay(
  loaded: THREE.Object3D,
  targetGroup: THREE.Group,
  hiddenBasemap = false,
): void {
  loaded.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  loaded.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return;
    let ancestor = object.parent;
    while (ancestor) {
      if (!ancestor.visible) return;
      if (ancestor === loaded) break;
      ancestor = ancestor.parent;
    }
    const geometry = object.geometry;
    const position = geometry.getAttribute("position");
    if (!position) return;
    meshes.push(object);
  });
  // Split every world-space triangle at Z=0 so each classified patch stays on
  // the correct side of the baseline, including triangles that cross it.
  const above: number[] = [];
  const below: number[] = [];
  const segments: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (const mesh of meshes) {
    const geometry = mesh.geometry;
    const position = geometry.getAttribute("position");
    if (!position) continue;
    const index = geometry.index;
    const count = index ? Math.floor(index.count / 3) : Math.floor(position.count / 3);
    for (let tri = 0; tri < count; tri++) {
      const ia = index ? index.getX(tri * 3) : tri * 3;
      const ib = index ? index.getX(tri * 3 + 1) : tri * 3 + 1;
      const ic = index ? index.getX(tri * 3 + 2) : tri * 3 + 2;
      a.fromBufferAttribute(position, ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(mesh.matrixWorld);
      const appendClipped = (vertices: THREE.Vector3[], positive: boolean, output: number[]) => {
        const clipped: THREE.Vector3[] = [];
        for (let i = 0; i < vertices.length; i++) {
          const current = vertices[i]!;
          const next = vertices[(i + 1) % vertices.length]!;
          const currentInside = positive ? current.z >= 0 : current.z <= 0;
          const nextInside = positive ? next.z >= 0 : next.z <= 0;
          if (currentInside) clipped.push(current);
          if (currentInside !== nextInside) {
            const t = current.z / (current.z - next.z);
            clipped.push(
              new THREE.Vector3(
                THREE.MathUtils.lerp(current.x, next.x, t),
                THREE.MathUtils.lerp(current.y, next.y, t),
                0,
              ),
            );
          }
        }
        for (let i = 1; i + 1 < clipped.length; i++) {
          for (const point of [clipped[0]!, clipped[i]!, clipped[i + 1]!]) {
            output.push(point.x, point.y, point.z);
          }
        }
      };
      appendClipped([a, b, c], true, above);
      appendClipped([a, b, c], false, below);
      const hits: THREE.Vector3[] = [];
      const edges: [THREE.Vector3, THREE.Vector3][] = [
        [a, b],
        [b, c],
        [c, a],
      ];
      for (const [p, q] of edges) {
        if ((p.z >= 0 && q.z < 0) || (p.z < 0 && q.z >= 0)) {
          const t = p.z / (p.z - q.z);
          hits.push(new THREE.Vector3(THREE.MathUtils.lerp(p.x, q.x, t), THREE.MathUtils.lerp(p.y, q.y, t), 0.025));
        }
      }
      if (hits.length >= 2) segments.push(hits[0]!.x, hits[0]!.y, 0.025, hits[1]!.x, hits[1]!.y, 0.025);
    }
  }
  const regions = hiddenBasemap
    ? ([
        [above, 0x14734f, 0.3],
        [below, 0x751a48, 0.72],
      ] as const)
    : ([
        [above, 0x6ee7a8, 0.24],
        [below, 0xf472b6, 0.24],
      ] as const);
  for (const [positions, color, opacity] of regions) {
    if (!positions.length) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const regions = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        // Each mesh triangle contributes a clipped region. When the source has
        // overlapping surfaces, the first visible fill fragment owns the pixel
        // so the same translucent tint is not composited repeatedly into bands.
        depthWrite: true,
        depthFunc: THREE.LessDepth,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    regions.renderOrder = 900;
    targetGroup.add(regions);
  }
  if (segments.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(segments, 3));
    const lines = new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, depthTest: false }),
    );
    lines.renderOrder = 960;
    targetGroup.add(lines);
  }
}

export function buildGroundAlignOverlay(options: {
  loaded: THREE.Object3D;
  overlays: THREE.Group;
  mode: "plane" | "vertical" | "height";
  pointsLocal: readonly WorldVec3[];
  flip: boolean;
  cameraWorldPos: THREE.Vector3;
  showPreviewPlane?: boolean;
}): void {
  const { loaded, overlays, pointsLocal, mode } = options;
  loaded.updateMatrixWorld(true);
  const points = pointsLocal.map((p) => new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(loaded.matrixWorld));
  const bounds = worldBounds(loaded);
  bounds.getSize(_size);
  const diag = _size.length();
  const radius = THREE.MathUtils.clamp(diag * 0.002, 0.08, 0.35);
  for (const point of points) {
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xffb020, depthTest: false }),
    );
    marker.position.copy(point);
    marker.renderOrder = 1001;
    overlays.add(marker);
  }
  if (mode === "plane") {
    if (points.length === 2) addLine(overlays, points, 0xffb020);
    if (points.length >= 3) {
      const [w0, w1, w2] = points;
      if (!w0 || !w1 || !w2) return;
      addLine(overlays, [w0, w1, w2, w0], 0xffb020);
      const tri = new THREE.Mesh(
        new THREE.BufferGeometry().setFromPoints([w0, w1, w2]),
        new THREE.MeshBasicMaterial({
          color: 0xffb020,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      tri.geometry.setIndex([0, 1, 2]);
      tri.renderOrder = 2;
      overlays.add(tri);
      const normal = new THREE.Vector3().subVectors(w1, w0).cross(new THREE.Vector3().subVectors(w2, w0));
      if (options.showPreviewPlane !== false && normal.lengthSq() > 1e-12) {
        normal.normalize();
        const cen = w0
          .clone()
          .add(w1)
          .add(w2)
          .multiplyScalar(1 / 3);
        if (normal.dot(options.cameraWorldPos.clone().sub(cen)) < 0) normal.negate();
        if (options.flip) normal.negate();
        bounds.getCenter(_center);
        const size = Math.max(diag * 1.1, 10);
        const projectedCenter = _center.clone().addScaledVector(normal, -normal.dot(_center.clone().sub(w0)));
        const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
        const preview = new THREE.Mesh(
          new THREE.PlaneGeometry(size, size),
          new THREE.MeshBasicMaterial({
            color: 0x2f6bff,
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        preview.position.copy(projectedCenter);
        preview.quaternion.copy(orientation);
        preview.renderOrder = 2;
        overlays.add(preview);
        const grid = new THREE.GridHelper(size, 16, 0x93c5fd, 0x60a5fa);
        grid.quaternion
          .copy(orientation)
          .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
        grid.position.copy(projectedCenter);
        const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
        for (const material of gridMats) {
          material.transparent = true;
          material.opacity = 0.3;
          material.depthWrite = false;
        }
        grid.renderOrder = 3;
        overlays.add(grid);
        const arrowLength = THREE.MathUtils.clamp(diag * 0.12, 3, 25);
        const arrow = new THREE.ArrowHelper(
          normal,
          cen,
          arrowLength,
          0x93c5fd,
          Math.min(arrowLength * 0.2, 3),
          Math.min(arrowLength * 0.12, 1.8),
        );
        arrow.renderOrder = 4;
        overlays.add(arrow);
      }
    }
  } else if (mode === "vertical" && points.length === 2) {
    const [w0, w1] = points;
    if (w0 && w1) {
      addLine(overlays, [w0, w1], 0xffb020);
      const direction = w1
        .clone()
        .sub(w0)
        .normalize()
        .multiplyScalar(options.flip ? -1 : 1);
      overlays.add(new THREE.ArrowHelper(direction, w0, w0.distanceTo(w1), 0xffb020));
    }
  } else if (mode === "height" && points.length === 1) {
    const p = points[0];
    if (p) {
      const ground = new THREE.Vector3(p.x, p.y, 0);
      addLine(overlays, [p, ground], 0x38bdf8);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 1, 32),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, depthTest: false }),
      );
      ring.position.copy(ground);
      ring.renderOrder = 1000;
      overlays.add(ring);
    }
  }
}

export function createGroundHoverMarker(): THREE.Mesh {
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 1, 32),
    new THREE.MeshBasicMaterial({ color: 0xffb020, depthTest: false, side: THREE.DoubleSide }),
  );
  marker.visible = false;
  marker.renderOrder = 1000;
  return marker;
}

export function updateGroundHoverMarker(
  marker: THREE.Mesh,
  hitWorldPos: THREE.Vector3 | null,
  camera: THREE.PerspectiveCamera,
  viewportHeightPx: number,
): void {
  if (!hitWorldPos || viewportHeightPx <= 0) {
    marker.visible = false;
    return;
  }
  const distance = camera.position.distanceTo(hitWorldPos);
  const worldPerPixel = (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / viewportHeightPx;
  marker.position.copy(hitWorldPos);
  marker.scale.setScalar(worldPerPixel * 12);
  marker.visible = Number.isFinite(worldPerPixel);
}

export function hitTestGroundPointMarker(
  clientX: number,
  clientY: number,
  domElement: HTMLElement,
  camera: THREE.PerspectiveCamera,
  loaded: THREE.Object3D,
  pointsLocal: readonly WorldVec3[],
  thresholdPx = 14,
): number {
  const rect = domElement.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return -1;
  loaded.updateMatrixWorld(true);
  camera.updateMatrixWorld();
  let nearestIndex = -1;
  let nearestDistance = thresholdPx;
  pointsLocal.forEach((point, index) => {
    _projected.set(point.x, point.y, point.z).applyMatrix4(loaded.matrixWorld).project(camera);
    if (_projected.z < -1 || _projected.z > 1) return;
    const x = rect.left + (_projected.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-_projected.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(x - clientX, y - clientY);
    if (distance <= nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });
  return nearestIndex;
}

export function computeWorldBoundingCenter(loaded: THREE.Object3D): THREE.Vector3 {
  loaded.updateMatrixWorld(true);
  return worldBounds(loaded).getCenter(new THREE.Vector3());
}
