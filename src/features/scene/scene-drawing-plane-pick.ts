import type { Cartesian2, Cartesian3, Viewer } from "cesium";
import { missionOrigin, type StudioMission } from "@/domain/mission-model";
import { lngLatToEnu } from "./mission-scene-helpers";
import { missionGroundElevation, missionRenderedHeight } from "./mission-ground-elevation";

type CesiumNS = typeof import("cesium");

/** Intersect camera pick ray with the terrain-following drawing plane `ground(x, y) + planeAlt`. */
export function solveRayAtDrawingAltitude({
  viewer,
  Cesium,
  mission,
  position,
  planeAlt,
  pickVisibleSurface,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  mission: StudioMission;
  position: Cartesian2;
  planeAlt: number;
  pickVisibleSurface: (position: Cartesian2) => Cartesian3 | undefined;
}): Cartesian3 | undefined {
  const ray = viewer.camera.getPickRay(position);
  if (!ray) return undefined;
  const originGeo = missionOrigin(mission);
  const planeAtHeight = (lng: number, lat: number, height: number): Cartesian3 | undefined => {
    const planePoint = Cesium.Cartesian3.fromDegrees(lng, lat, height);
    const normal = Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(planePoint, new Cesium.Cartesian3());
    const plane = new Cesium.Plane(normal, -Cesium.Cartesian3.dot(normal, planePoint));
    const hit = Cesium.IntersectionTests.rayPlane(ray, plane, new Cesium.Cartesian3());
    return hit && Number.isFinite(hit.x) && Number.isFinite(hit.y) && Number.isFinite(hit.z) ? hit : undefined;
  };
  const hitFlat = planeAtHeight(
    originGeo.lng,
    originGeo.lat,
    missionRenderedHeight(viewer, Cesium, mission, originGeo, { x: 0, y: 0, z: planeAlt }),
  );
  const altErrorAt = (point: Cartesian3): { err: number; targetHeight: number; lng: number; lat: number } | null => {
    const carto = Cesium.Cartographic.fromCartesian(point);
    if (
      !carto ||
      !Number.isFinite(carto.longitude) ||
      !Number.isFinite(carto.latitude) ||
      !Number.isFinite(carto.height)
    )
      return null;
    const lng = (carto.longitude * 180) / Math.PI;
    const lat = (carto.latitude * 180) / Math.PI;
    const targetHeight =
      missionGroundElevation(viewer, Cesium, mission, originGeo, lngLatToEnu(lng, lat, originGeo)) + planeAlt;
    if (!Number.isFinite(targetHeight)) return null;
    return { err: carto.height - targetHeight, targetHeight, lng, lat };
  };
  const flatCheck = hitFlat ? altErrorAt(hitFlat) : null;
  if (hitFlat && (!flatCheck || Math.abs(flatCheck.err) <= 0.02)) return hitFlat;
  const u = Cesium.Cartesian3.normalize(ray.direction, new Cesium.Cartesian3());
  const pointAt = (s: number) =>
    Cesium.Cartesian3.add(
      ray.origin,
      Cesium.Cartesian3.multiplyByScalar(u, s, new Cesium.Cartesian3()),
      new Cesium.Cartesian3(),
    );
  const distanceOf = (point: Cartesian3) =>
    Cesium.Cartesian3.dot(Cesium.Cartesian3.subtract(point, ray.origin, new Cesium.Cartesian3()), u);
  const visibleHit = pickVisibleSurface(position);
  let s =
    visibleHit && [visibleHit.x, visibleHit.y, visibleHit.z].every(Number.isFinite)
      ? Math.max(1, distanceOf(visibleHit))
      : hitFlat
        ? Math.max(1, distanceOf(hitFlat))
        : 100;
  for (let step = 0; step < 6; step += 1) {
    const candidate = pointAt(s);
    const check = altErrorAt(candidate);
    if (!check) break;
    if (Math.abs(check.err) <= 0.02) return candidate;
    const refined = planeAtHeight(check.lng, check.lat, check.targetHeight);
    if (!refined) break;
    const sNext = distanceOf(refined);
    if (!(sNext > 1)) break;
    const nextCheck = altErrorAt(refined);
    if (nextCheck && Math.abs(nextCheck.err) <= 0.02) return refined;
    if (nextCheck && Math.abs(nextCheck.err) < Math.abs(check.err)) s = sNext;
    else break;
  }
  let sLo = s;
  let errLo = altErrorAt(pointAt(sLo))?.err;
  let sHi = s;
  let errHi = errLo;
  for (let step = 0; step < 12 && errLo !== undefined && errLo < 0 && sLo > 1; step += 1) {
    sHi = sLo;
    errHi = errLo;
    sLo = Math.max(1, sLo * 0.5);
    errLo = altErrorAt(pointAt(sLo))?.err;
  }
  for (let step = 0; step < 12 && errHi !== undefined && errHi > 0; step += 1) {
    sLo = sHi;
    errLo = errHi;
    sHi = sHi * 1.5 + Math.max(25, planeAlt * 2);
    errHi = altErrorAt(pointAt(sHi))?.err;
  }
  if (errLo === undefined || errHi === undefined || errLo < 0 || errHi > 0) return hitFlat ?? visibleHit;
  for (let step = 0; step < 14; step += 1) {
    const sMid = (sLo + sHi) * 0.5;
    const errMid = altErrorAt(pointAt(sMid))?.err;
    if (errMid === undefined) break;
    if (Math.abs(errMid) <= 0.02) return pointAt(sMid);
    if (errMid > 0) sLo = sMid;
    else sHi = sMid;
  }
  return pointAt((sLo + sHi) * 0.5);
}
