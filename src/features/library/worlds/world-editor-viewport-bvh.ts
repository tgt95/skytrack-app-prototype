import * as THREE from "three";

const BVH_MIN_TRIANGLES = 1024;
const BVH_LEAF_TRIANGLES = 16;

interface MeshBvh {
  nodeBounds: Float32Array;
  nodeData: Int32Array;
  triOrder: Uint32Array;
  posAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  idxAttr: THREE.BufferAttribute | null;
}

const geometryBvhCache = new WeakMap<THREE.BufferGeometry, MeshBvh | null>();

const _invMatrix = new THREE.Matrix4();
const _localRay = new THREE.Ray();
const _box = new THREE.Box3();
const _boxHit = new THREE.Vector3();
const _triHit = new THREE.Vector3();
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _worldHit = new THREE.Vector3();
const _fallbackRaycaster = new THREE.Raycaster();

function buildMeshBvh(geometry: THREE.BufferGeometry): MeshBvh | null {
  const posAttr = geometry.getAttribute("position");
  if (!posAttr || posAttr.count === 0) return null;
  const idxAttr = geometry.getIndex();
  const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (triCount < BVH_MIN_TRIANGLES) return null;

  const triBounds = new Float32Array(triCount * 6);
  const triCentroids = new Float32Array(triCount * 3);
  const triOrder = new Uint32Array(triCount);

  for (let t = 0; t < triCount; t += 1) {
    triOrder[t] = t;
    const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

    const x0 = posAttr.getX(i0);
    const y0 = posAttr.getY(i0);
    const z0 = posAttr.getZ(i0);
    const x1 = posAttr.getX(i1);
    const y1 = posAttr.getY(i1);
    const z1 = posAttr.getZ(i1);
    const x2 = posAttr.getX(i2);
    const y2 = posAttr.getY(i2);
    const z2 = posAttr.getZ(i2);

    const b6 = t * 6;
    triBounds[b6] = Math.min(x0, x1, x2);
    triBounds[b6 + 1] = Math.min(y0, y1, y2);
    triBounds[b6 + 2] = Math.min(z0, z1, z2);
    triBounds[b6 + 3] = Math.max(x0, x1, x2);
    triBounds[b6 + 4] = Math.max(y0, y1, y2);
    triBounds[b6 + 5] = Math.max(z0, z1, z2);

    const c3 = t * 3;
    triCentroids[c3] = (x0 + x1 + x2) / 3;
    triCentroids[c3 + 1] = (y0 + y1 + y2) / 3;
    triCentroids[c3 + 2] = (z0 + z1 + z2) / 3;
  }

  const maxNodes = Math.max(1, triCount * 2);
  const nodeBounds = new Float32Array(maxNodes * 6);
  const nodeData = new Int32Array(maxNodes * 2);
  let nodeCount = 0;

  const buildNode = (start: number, count: number): number => {
    const nodeIdx = nodeCount;
    nodeCount += 1;

    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let maxZ = Number.NEGATIVE_INFINITY;
    let cMinX = Number.POSITIVE_INFINITY;
    let cMinY = Number.POSITIVE_INFINITY;
    let cMinZ = Number.POSITIVE_INFINITY;
    let cMaxX = Number.NEGATIVE_INFINITY;
    let cMaxY = Number.NEGATIVE_INFINITY;
    let cMaxZ = Number.NEGATIVE_INFINITY;

    for (let i = start; i < start + count; i += 1) {
      const t = triOrder[i] ?? 0;
      const b6 = t * 6;
      const c3 = t * 3;
      const bx0 = triBounds[b6] ?? 0;
      const by0 = triBounds[b6 + 1] ?? 0;
      const bz0 = triBounds[b6 + 2] ?? 0;
      const bx1 = triBounds[b6 + 3] ?? 0;
      const by1 = triBounds[b6 + 4] ?? 0;
      const bz1 = triBounds[b6 + 5] ?? 0;
      if (bx0 < minX) minX = bx0;
      if (by0 < minY) minY = by0;
      if (bz0 < minZ) minZ = bz0;
      if (bx1 > maxX) maxX = bx1;
      if (by1 > maxY) maxY = by1;
      if (bz1 > maxZ) maxZ = bz1;

      const cx = triCentroids[c3] ?? 0;
      const cy = triCentroids[c3 + 1] ?? 0;
      const cz = triCentroids[c3 + 2] ?? 0;
      if (cx < cMinX) cMinX = cx;
      if (cy < cMinY) cMinY = cy;
      if (cz < cMinZ) cMinZ = cz;
      if (cx > cMaxX) cMaxX = cx;
      if (cy > cMaxY) cMaxY = cy;
      if (cz > cMaxZ) cMaxZ = cz;
    }

    const nb = nodeIdx * 6;
    nodeBounds[nb] = minX;
    nodeBounds[nb + 1] = minY;
    nodeBounds[nb + 2] = minZ;
    nodeBounds[nb + 3] = maxX;
    nodeBounds[nb + 4] = maxY;
    nodeBounds[nb + 5] = maxZ;

    if (count <= BVH_LEAF_TRIANGLES) {
      nodeData[nodeIdx * 2] = start;
      nodeData[nodeIdx * 2 + 1] = -count;
      return nodeIdx;
    }

    const sx = cMaxX - cMinX;
    const sy = cMaxY - cMinY;
    const sz = cMaxZ - cMinZ;
    const axis = sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2;
    const mid = (axis === 0 ? cMinX + cMaxX : axis === 1 ? cMinY + cMaxY : cMinZ + cMaxZ) * 0.5;

    let left = start;
    let right = start + count - 1;
    while (left <= right) {
      while (left <= right && (triCentroids[(triOrder[left] ?? 0) * 3 + axis] ?? 0) < mid) {
        left += 1;
      }
      while (left <= right && (triCentroids[(triOrder[right] ?? 0) * 3 + axis] ?? 0) >= mid) {
        right -= 1;
      }
      if (left < right) {
        const tmp = triOrder[left] ?? 0;
        triOrder[left] = triOrder[right] ?? 0;
        triOrder[right] = tmp;
        left += 1;
        right -= 1;
      }
    }
    if (left === start || left === start + count) left = start + (count >> 1);

    const leftChild = buildNode(start, left - start);
    const rightChild = buildNode(left, start + count - left);
    nodeData[nodeIdx * 2] = leftChild;
    nodeData[nodeIdx * 2 + 1] = rightChild;
    return nodeIdx;
  };

  buildNode(0, triCount);
  return { nodeBounds, nodeData, triOrder, posAttr, idxAttr };
}

function getMeshBvh(geometry: THREE.BufferGeometry): MeshBvh | null {
  const cached = geometryBvhCache.get(geometry);
  if (cached !== undefined) return cached;
  const built = buildMeshBvh(geometry);
  geometryBvhCache.set(geometry, built);
  return built;
}

function intersectNodeBox(bvh: MeshBvh, nodeIdx: number, localRay: THREE.Ray): number {
  const nb = nodeIdx * 6;
  _box.min.set(bvh.nodeBounds[nb] ?? 0, bvh.nodeBounds[nb + 1] ?? 0, bvh.nodeBounds[nb + 2] ?? 0);
  _box.max.set(bvh.nodeBounds[nb + 3] ?? 0, bvh.nodeBounds[nb + 4] ?? 0, bvh.nodeBounds[nb + 5] ?? 0);
  const hit = localRay.intersectBox(_box, _boxHit);
  return hit ? hit.distanceToSquared(localRay.origin) : Number.POSITIVE_INFINITY;
}

function resolveMaterialSide(mesh: THREE.Mesh): THREE.Side {
  if (Array.isArray(mesh.material)) {
    return mesh.material.some((m) => m.side === THREE.DoubleSide) ? THREE.DoubleSide : THREE.FrontSide;
  }
  return mesh.material.side;
}

function intersectTriangleWithSide(localRay: THREE.Ray, side: THREE.Side, target: THREE.Vector3): THREE.Vector3 | null {
  if (side === THREE.BackSide) {
    return localRay.intersectTriangle(_v2, _v1, _v0, true, target);
  }
  return localRay.intersectTriangle(_v0, _v1, _v2, side === THREE.FrontSide, target);
}

function raycastMeshBvh(
  mesh: THREE.Mesh,
  bvh: MeshBvh,
  worldRay: THREE.Ray,
  collectAll: boolean,
  outHits: THREE.Vector3[],
): { point: THREE.Vector3; distSq: number } | null {
  if (_invMatrix.copy(mesh.matrixWorld).determinant() === 0) return null;
  _invMatrix.invert();
  _localRay.copy(worldRay).applyMatrix4(_invMatrix);

  const side = resolveMaterialSide(mesh);
  let bestLocalDistSq = Number.POSITIVE_INFINITY;
  const bestLocalPoint = new THREE.Vector3();
  let hasHit = false;

  const stack: number[] = [];
  if (Number.isFinite(intersectNodeBox(bvh, 0, _localRay))) {
    stack.push(0);
  }

  while (stack.length > 0) {
    const nodeIdx = stack.pop();
    if (nodeIdx === undefined) break;
    const d0 = bvh.nodeData[nodeIdx * 2] ?? 0;
    const d1 = bvh.nodeData[nodeIdx * 2 + 1] ?? 0;

    if (d1 < 0) {
      const end = d0 + -d1;
      for (let i = d0; i < end; i += 1) {
        const t = bvh.triOrder[i] ?? 0;
        const i0 = bvh.idxAttr ? bvh.idxAttr.getX(t * 3) : t * 3;
        const i1 = bvh.idxAttr ? bvh.idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = bvh.idxAttr ? bvh.idxAttr.getX(t * 3 + 2) : t * 3 + 2;
        _v0.fromBufferAttribute(bvh.posAttr, i0);
        _v1.fromBufferAttribute(bvh.posAttr, i1);
        _v2.fromBufferAttribute(bvh.posAttr, i2);
        const hit = intersectTriangleWithSide(_localRay, side, _triHit);
        if (!hit) continue;
        const localDistSq = hit.distanceToSquared(_localRay.origin);
        if (collectAll) {
          outHits.push(hit.clone().applyMatrix4(mesh.matrixWorld));
        } else if (localDistSq < bestLocalDistSq) {
          bestLocalDistSq = localDistSq;
          bestLocalPoint.copy(hit);
          hasHit = true;
        }
      }
      continue;
    }

    const leftDistSq = intersectNodeBox(bvh, d0, _localRay);
    const rightDistSq = intersectNodeBox(bvh, d1, _localRay);
    const leftOk = collectAll ? Number.isFinite(leftDistSq) : leftDistSq < bestLocalDistSq;
    const rightOk = collectAll ? Number.isFinite(rightDistSq) : rightDistSq < bestLocalDistSq;

    if (leftOk && rightOk) {
      // Push farther child first so closer child pops first and tightens bestLocalDistSq early.
      if (leftDistSq < rightDistSq) {
        stack.push(d1, d0);
      } else {
        stack.push(d0, d1);
      }
    } else if (leftOk) {
      stack.push(d0);
    } else if (rightOk) {
      stack.push(d1);
    }
  }

  if (collectAll || !hasHit) return null;
  const point = bestLocalPoint.applyMatrix4(mesh.matrixWorld);
  return { point, distSq: point.distanceToSquared(worldRay.origin) };
}

function walkVisibleMeshes(object: THREE.Object3D, visit: (mesh: THREE.Mesh) => void) {
  if (!object.visible) return;
  const mesh = object as THREE.Mesh;
  if (mesh.isMesh && mesh.geometry) {
    visit(mesh);
  }
  for (const child of object.children) {
    walkVisibleMeshes(child, visit);
  }
}

export function warmObjectPickingCache(root: THREE.Object3D) {
  walkVisibleMeshes(root, (mesh) => {
    getMeshBvh(mesh.geometry);
  });
}

export function pickObjectSurface(root: THREE.Object3D, worldRay: THREE.Ray): THREE.Vector3 | null {
  root.updateMatrixWorld(true);
  let bestDistSq = Number.POSITIVE_INFINITY;
  let bestPoint: THREE.Vector3 | null = null;

  walkVisibleMeshes(root, (mesh) => {
    const bvh = Array.isArray(mesh.material) && mesh.geometry.groups.length > 0 ? null : getMeshBvh(mesh.geometry);
    if (bvh) {
      const hit = raycastMeshBvh(mesh, bvh, worldRay, false, []);
      if (hit && hit.distSq < bestDistSq) {
        bestDistSq = hit.distSq;
        bestPoint = hit.point;
      }
      return;
    }
    _fallbackRaycaster.ray.copy(worldRay);
    const hits = _fallbackRaycaster.intersectObject(mesh, false);
    const nearest = hits[0];
    if (!nearest) return;
    const distSq = nearest.point.distanceToSquared(worldRay.origin);
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestPoint = nearest.point.clone();
    }
  });

  return bestPoint;
}

export function collectObjectRayHits(root: THREE.Object3D, worldRay: THREE.Ray): THREE.Vector3[] {
  root.updateMatrixWorld(true);
  const results: THREE.Vector3[] = [];
  walkVisibleMeshes(root, (mesh) => {
    const bvh = Array.isArray(mesh.material) && mesh.geometry.groups.length > 0 ? null : getMeshBvh(mesh.geometry);
    if (bvh) {
      raycastMeshBvh(mesh, bvh, worldRay, true, results);
      return;
    }
    _fallbackRaycaster.ray.copy(worldRay);
    const hits = _fallbackRaycaster.intersectObject(mesh, false);
    for (const hit of hits) {
      results.push(_worldHit.copy(hit.point).clone());
    }
  });
  return results;
}
