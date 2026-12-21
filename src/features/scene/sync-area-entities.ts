import { generateAreaScan, generateAreaTraversal, getAreaFlightAltitudeM, zoneKindOf } from "@/domain/mission-model";
import {
  enuToLngLat,
  MAX_AREA_DISTANCE_LABELS_PER_AREA,
  ROUTE_DISTANCE_LABEL_DETAIL_DISTANCE_M,
  missionDroneForAssignment,
  missionDroneIdentityColor,
} from "./mission-scene-helpers";
import { resolveMissionBlockCameraProfile } from "@/shared/drone-camera";
import type { AreaEntityContext } from "./committed-entity-context";
import { missionGroundElevation, missionRenderedHeight } from "./mission-ground-elevation";
import { ensureZoneContactSurface, pruneZoneContactSurfaces } from "./zone-contact-surface";
import { readMissionDesignPreferences } from "@/shared/mission-design-preferences";
import { distanceToDisplay, distanceUnit, formatDistance } from "@/shared/measurement-units";

/** Add Area/zone boundaries, scan lanes, and selected vertical handles. */
export function addAreaAndAvoidEntities({
  viewer,
  Cesium,
  mission,
  origin,
  cssColor,
  selection,
  showAreaSurface,
  worldModelActive = false,
  worldModelSurfaceKey = "",
}: AreaEntityContext): void {
  const preferences = readMissionDesignPreferences();
  const activeContactSurfaceIds = new Set<string>();
  const renderedHeight = (point: { x: number; y: number; z: number }) =>
    missionRenderedHeight(viewer, Cesium, mission, origin, point);
  const areaLabelStyle = {
    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
    outlineColor: Cesium.Color.BLACK.withAlpha(0.9),
    outlineWidth: 2,
  };
  const zoneEntity = (
    kind: "area" | "avoid",
    id: string,
    label: string,
    ring: { x: number; y: number }[],
    extrudeM?: number,
    baseM?: number,
    zoneKind?: "exclusion" | "inclusion" | "noLanding",
  ) => {
    if (ring.length < 3) return;
    const deg = ring.flatMap((p) => {
      const g = enuToLngLat(p.x, p.y, origin);
      return [g.lng, g.lat];
    });
    const hasVerticalVolume = kind === "avoid" && zoneKind !== "noLanding";
    const colorToken =
      kind === "area"
        ? "--primary"
        : zoneKind === "inclusion"
          ? "--success"
          : zoneKind === "noLanding"
            ? "--warning"
            : "--destructive";
    const selected = selection?.kind === kind && selection.id === id;
    const assignedDroneId = kind === "area" ? mission.areas.find((area) => area.id === id)?.assignedDroneId : undefined;
    const assignedDrone = kind === "area" ? missionDroneForAssignment(mission, assignedDroneId) : undefined;
    const areaUnassigned =
      kind === "area" && (assignedDroneId === null || (assignedDroneId !== undefined && !assignedDrone));
    const identityColor = kind === "area" ? missionDroneIdentityColor(Cesium, mission, assignedDroneId, 1) : undefined;
    const height = Math.max(0, extrudeM ?? 0);
    // Footprints render at their saved base altitude (legacy 0 keeps the
    // previous 0.15 m mock-floor look). Avoid prisms extrude upward from
    // the base; height 0 still renders a flat footprint.
    const base = Math.max(0, baseM ?? 0);
    // Sample terrain directly. Ground-clamped entities can blank the scene
    // when a polygon is committed, so mission surfaces use per-position heights.
    const followsGround = kind === "avoid" && zoneKind === "noLanding";
    // Every zone drawn over a 3D World follows its mesh at the footprint.
    // Keep Area terrain rendering and the No landing special case, while
    // extending terrain sampling to Exclusion and Inclusion volumes.
    const followsTerrain =
      kind === "area" || followsGround || (kind === "avoid" && hasVerticalVolume && worldModelActive);
    const drapedVolume = kind === "avoid" && hasVerticalVolume && worldModelActive;
    const sampleWorldBatch = (points: { x: number; y: number }[]): (number | null)[] => {
      if (!worldModelActive || !followsTerrain || !viewer.scene.sampleHeightSupported || points.length === 0) {
        return points.map(() => null);
      }
      const primitives = viewer.scene.primitives as unknown as {
        length?: number;
        get?: (index: number) => { _msSurfaceRole?: string; show?: boolean; ready?: boolean } | undefined;
      };
      const primitiveCount = typeof primitives?.length === "number" ? primitives.length : 0;
      let hasReadyWorldModel = false;
      const hiddenPrimitives: Array<{ primitive: { show?: boolean }; prevShow: boolean }> = [];
      for (let i = 0; i < primitiveCount; i += 1) {
        const primitive = primitives.get?.(i);
        if (!primitive) continue;
        if (primitive._msSurfaceRole === "world") {
          if (primitive.ready !== false) hasReadyWorldModel = true;
        } else if (primitive.show !== false) {
          hiddenPrimitives.push({ primitive, prevShow: primitive.show ?? true });
        }
      }
      if (!hasReadyWorldModel) return points.map(() => null);
      const prevGlobeShow = viewer.scene.globe?.show;
      try {
        // Temporarily hide all non-world primitives (Entity overlays, waypoints, scan lanes,
        // drones) and the globe so sampleHeight can only intersect the 3D World GLB surface.
        for (const entry of hiddenPrimitives) entry.primitive.show = false;
        if (viewer.scene.globe) viewer.scene.globe.show = false;
        return points.map((point) => {
          const geo = enuToLngLat(point.x, point.y, origin);
          try {
            const sampled = viewer.scene.sampleHeight(Cesium.Cartographic.fromDegrees(geo.lng, geo.lat));
            if (typeof sampled === "number" && Number.isFinite(sampled) && Math.abs(sampled) < 10000) {
              return sampled;
            }
          } catch {
            /* fallback to interpolation / missionGroundElevation */
          }
          return null;
        });
      } finally {
        for (const entry of hiddenPrimitives) entry.primitive.show = entry.prevShow;
        if (viewer.scene.globe && typeof prevGlobeShow === "boolean") viewer.scene.globe.show = prevGlobeShow;
      }
    };
    const subdividedRing = (source: { x: number; y: number }[]) => {
      if (!worldModelActive || !followsTerrain) return source;
      const points: { x: number; y: number }[] = [];
      for (let i = 0; i < source.length; i += 1) {
        const a = source[i];
        const b = source[(i + 1) % source.length];
        if (!a || !b) continue;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        // Per-position polygons are triangulated without Cesium subdividing
        // their heights. Keep the sampled edge dense enough to follow small
        // GLB ridges instead of bridging them with long straight segments.
        const steps = Math.max(1, Math.min(96, Math.ceil(dist / 0.75)));
        for (let s = 0; s < steps; s += 1) {
          const t = s / steps;
          points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        }
      }
      return points;
    };
    const terrainCenter = ring.reduce(
      (center, point) => ({
        x: center.x + point.x / ring.length,
        y: center.y + point.y / ring.length,
      }),
      { x: 0, y: 0 },
    );
    const activeTerrainRing = followsTerrain ? subdividedRing(ring) : ring;
    const batchSamples = followsTerrain
      ? sampleWorldBatch([terrainCenter, ...activeTerrainRing])
      : [sampleWorldBatch([terrainCenter])[0] ?? null];
    const terrainBase = batchSamples[0] ?? missionGroundElevation(viewer, Cesium, mission, origin, terrainCenter);
    const volumeBase = terrainBase + base;
    // In a 3D World GLB, Area and zone footprints follow the sampled surface
    // (small lift avoids z-fighting); volume tops keep their saved base altitude.
    const surfaceOffset = worldModelActive && followsTerrain ? 0.04 : followsGround ? 0.02 : base > 0 ? base : 0.15;
    const sampledHeights = followsTerrain ? batchSamples.slice(1) : [];
    const resolvedHeights = sampledHeights.map((value, index) => {
      if (value !== null) return value;
      if (worldModelActive && followsTerrain) {
        const count = sampledHeights.length;
        let prevIdx = -1;
        let prevVal: number | null = null;
        for (let step = 1; step < count; step += 1) {
          const idx = (index - step + count) % count;
          const candidate = sampledHeights[idx];
          if (typeof candidate === "number") {
            prevIdx = step;
            prevVal = candidate;
            break;
          }
        }
        let nextIdx = -1;
        let nextVal: number | null = null;
        for (let step = 1; step < count; step += 1) {
          const idx = (index + step) % count;
          const candidate = sampledHeights[idx];
          if (typeof candidate === "number") {
            nextIdx = step;
            nextVal = candidate;
            break;
          }
        }
        if (prevVal !== null && nextVal !== null && prevIdx > 0 && nextIdx > 0) {
          return (prevVal * nextIdx + nextVal * prevIdx) / (prevIdx + nextIdx);
        }
        if (prevVal !== null) return prevVal;
        if (nextVal !== null) return nextVal;
      }
      const point = activeTerrainRing[index];
      return point ? missionGroundElevation(viewer, Cesium, mission, origin, point) : terrainBase;
    });
    const terrainBaseOffset = drapedVolume ? 0 : hasVerticalVolume ? base : 0;
    const terrainRingHeights = (offset: number, close = false) => {
      const flat = activeTerrainRing.flatMap((point, index) => {
        const geo = enuToLngLat(point.x, point.y, origin);
        return [geo.lng, geo.lat, (resolvedHeights[index] ?? terrainBase) + terrainBaseOffset + offset];
      });
      if (close) {
        const first = activeTerrainRing[0];
        if (first) {
          const firstGeo = enuToLngLat(first.x, first.y, origin);
          flat.push(firstGeo.lng, firstGeo.lat, (resolvedHeights[0] ?? terrainBase) + terrainBaseOffset + offset);
        }
      }
      return Cesium.Cartesian3.fromDegreesArrayHeights(flat);
    };
    const drapedWall = drapedVolume
      ? (() => {
          const positions: number[] = [];
          const minimumHeights: number[] = [];
          const maximumHeights: number[] = [];
          for (let index = 0; index <= activeTerrainRing.length; index += 1) {
            const ringIndex = index % activeTerrainRing.length;
            const point = activeTerrainRing[ringIndex];
            if (!point) continue;
            const geo = enuToLngLat(point.x, point.y, origin);
            positions.push(geo.lng, geo.lat);
            // Let the wall overlap the mesh slightly so sampling precision cannot leave a visible seam.
            minimumHeights.push((resolvedHeights[ringIndex] ?? terrainBase) + surfaceOffset - 0.25);
            maximumHeights.push(volumeBase + height);
          }
          return {
            positions: Cesium.Cartesian3.fromDegreesArray(positions),
            minimumHeights,
            maximumHeights,
          };
        })()
      : null;
    const polygonHierarchy = followsTerrain
      ? terrainRingHeights(surfaceOffset)
      : Cesium.Cartesian3.fromDegreesArray(deg);
    const zoneMaterial = identityColor
      ? identityColor.withAlpha(selected ? 0.4 : 0.18)
      : cssColor(areaUnassigned ? "--muted-foreground" : colorToken, selected ? 0.4 : 0.18);
    const hasContactSurface =
      kind === "avoid" &&
      worldModelActive &&
      (hasVerticalVolume || followsGround) &&
      ensureZoneContactSurface({
        viewer,
        Cesium,
        role: "zone-contact-committed",
        surfaceId: id,
        worldModelKey: worldModelSurfaceKey,
        ring,
        origin,
        color: zoneMaterial,
        sampleWorldBatch,
      });
    if (hasContactSurface) activeContactSurfaceIds.add(id);
    viewer.entities.add({
      id: `ms-${kind}-${id}`,
      name: label,
      polygon: {
        hierarchy: polygonHierarchy,
        ...(followsTerrain ? { perPositionHeight: true } : { height: volumeBase }),
        // Height 0 means zero height: render a flat footprint, never a
        // positive-volume prism. Saved height stays clamped >= 0.
        extrudedHeight: hasVerticalVolume && height > 0 && !drapedVolume ? volumeBase + height : undefined,
        // The sampled primitive owns the full World contact surface; keep the
        // entity polygon for its existing boundary and use it as a fallback.
        material: hasContactSurface ? Cesium.Color.TRANSPARENT : zoneMaterial,
        outline: false,
      },
      ...(drapedWall
        ? {
            wall: {
              positions: drapedWall.positions,
              minimumHeights: drapedWall.minimumHeights,
              maximumHeights: drapedWall.maximumHeights,
              material: zoneMaterial,
              outline: false,
            },
          }
        : {}),
    });
    if (drapedWall) {
      viewer.entities.add({
        id: `ms-avoid-cap-${id}`,
        name: label,
        show: height > 0,
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(deg),
          height: volumeBase + height,
          material: zoneMaterial,
          outline: false,
        },
      });
    }
    const ringHeights = (heightM: number) => {
      const flat = ring.flatMap((p) => {
        const g = enuToLngLat(p.x, p.y, origin);
        return [g.lng, g.lat, heightM];
      });
      const first = ring[0];
      if (first) {
        const firstGeo = enuToLngLat(first.x, first.y, origin);
        flat.push(firstGeo.lng, firstGeo.lat, heightM);
      }
      return Cesium.Cartesian3.fromDegreesArrayHeights(flat);
    };
    const outlineColor = identityColor ?? cssColor(areaUnassigned ? "--muted-foreground" : colorToken, 1);
    const outlineMaterial = areaUnassigned
      ? new Cesium.PolylineDashMaterialProperty({ color: outlineColor })
      : outlineColor;
    viewer.entities.add({
      id: `ms-${kind}-outline-${id}`,
      polyline: {
        positions: followsTerrain ? terrainRingHeights(surfaceOffset, true) : ringHeights(volumeBase),
        width: selected ? 3 : 1.5,
        material: outlineMaterial,
        depthFailMaterial: new Cesium.PolylineDashMaterialProperty({
          color: outlineColor,
        }),
        arcType: Cesium.ArcType.NONE,
      },
    });
    if (hasVerticalVolume && height > 0) {
      viewer.entities.add({
        id: `ms-${kind}-top-outline-${id}`,
        polyline: {
          positions: ringHeights(volumeBase + height),
          width: selected ? 3 : 1.5,
          material: outlineMaterial,
          depthFailMaterial: new Cesium.PolylineDashMaterialProperty({
            color: outlineColor,
          }),
          arcType: Cesium.ArcType.NONE,
        },
      });
    }
  };
  for (const area of mission.areas) {
    // In 2D photogrammetry, keep the Area plane with its scan route. Rendering
    // the boundary at the drawing/launch altitude while scan lanes and photo
    // points sit at Recon altitude makes them appear detached in oblique view.
    const areaRenderAltitude =
      mission.worldType === "2D" ? getAreaFlightAltitudeM(area, mission.takeoffAltM, "2D") : (area.baseAltM ?? 0);
    if (mission.worldType !== "2D" || showAreaSurface) {
      zoneEntity("area", area.id, area.label, area.points, undefined, areaRenderAltitude);
    }
  }
  for (const avoid of mission.avoids)
    zoneEntity(
      "avoid",
      avoid.id,
      avoid.label,
      avoid.points,
      avoid.heightM ?? 15,
      avoid.baseAltM ?? 0,
      zoneKindOf(avoid),
    );
  pruneZoneContactSurfaces(viewer, "zone-contact-committed", activeContactSurfaceIds);

  // Area scan lanes: straight serpentine segments clipped inside the polygon.
  // Photogrammetry lanes share reconnaissance altitude with generated points.
  for (const area of mission.areas) {
    const cameraProfile = resolveMissionBlockCameraProfile(mission, area.assignedDroneId);
    const stored = area.scanLines;
    const lanes = stored && stored.length > 0 ? stored : generateAreaScan(area, cameraProfile);
    const assignedDrone = missionDroneForAssignment(mission, area.assignedDroneId);
    const areaUnassigned = area.assignedDroneId === null || (area.assignedDroneId !== undefined && !assignedDrone);
    const laneColor =
      missionDroneIdentityColor(Cesium, mission, area.assignedDroneId, 0.7) ??
      cssColor(areaUnassigned ? "--muted-foreground" : "--primary", 0.7);
    const laneMaterial = areaUnassigned ? new Cesium.PolylineDashMaterialProperty({ color: laneColor }) : laneColor;
    const areaWaypoints = mission.waypoints
      .filter((waypoint) => waypoint.generatedByArea === area.id)
      .sort((a, b) => a.seq - b.seq);
    const laneAlt = areaWaypoints[0]?.z ?? getAreaFlightAltitudeM(area, mission.takeoffAltM, mission.worldType ?? "3D");
    const traversal = generateAreaTraversal(area, lanes);
    if (preferences.showAreaScanLanes && traversal.length >= 2) {
      const flat: number[] = [];
      for (let pointIndex = 0; pointIndex < traversal.length; pointIndex += 1) {
        const p = traversal[pointIndex];
        if (!p) continue;
        const g = enuToLngLat(p.x, p.y, origin);
        flat.push(
          g.lng,
          g.lat,
          renderedHeight({
            x: p.x,
            y: p.y,
            z: areaWaypoints[pointIndex]?.z ?? laneAlt,
          }),
        );
      }
      viewer.entities.add({
        id: `ms-area-scan-${area.id}`,
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat),
          width: 2,
          material: laneMaterial,
          depthFailMaterial: new Cesium.PolylineDashMaterialProperty({
            color: laneColor,
          }),
          arcType: Cesium.ArcType.NONE,
        },
      });
      // Area flight-path leg labels: one-decimal distances between
      // consecutive traversal points (restores the generated-leg labels
      // lost when route labels narrowed to authored-only). Traversal
      // vertices only — never the polygon boundary ring.
      // Sample dense scan traversals instead of placing a distance on every leg.
      const distanceLabelStride = Math.max(1, Math.ceil((traversal.length - 1) / MAX_AREA_DISTANCE_LABELS_PER_AREA));
      for (let i = 1; preferences.showRouteDistances && i < traversal.length; i += 1) {
        if ((i - 1) % distanceLabelStride !== 0 && i !== traversal.length - 1) {
          continue;
        }
        const a = traversal[i - 1];
        const b = traversal[i];
        if (!a || !b) continue;
        const lengthM = Math.hypot(b.x - a.x, b.y - a.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const g = enuToLngLat(mid.x, mid.y, origin);
        const labelAlt = ((areaWaypoints[i - 1]?.z ?? laneAlt) + (areaWaypoints[i]?.z ?? laneAlt)) / 2;
        viewer.entities.add({
          id: `ms-area-len-${area.id}-${i}`,
          position: Cesium.Cartesian3.fromDegrees(g.lng, g.lat, renderedHeight({ ...mid, z: labelAlt })),
          label: {
            ...areaLabelStyle,
            text: formatDistance(lengthM, preferences.unitSystem),
            font: "600 12px sans-serif",
            fillColor: Cesium.Color.WHITE,
            pixelOffset: new Cesium.Cartesian2(0, -20),
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, ROUTE_DISTANCE_LABEL_DETAIL_DISTANCE_M),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
      }
    }
  }

  // Exclusion and Inclusion volumes expose a ground-center line + top handle.
  // The handle floats at a visual minimum so a zero-height volume stays
  // grabbable; the label always shows the saved height (>= 0). Line and
  // handle rise with the saved base altitude; drag edits height only.
  for (const avoid of mission.avoids) {
    if (zoneKindOf(avoid) === "noLanding") continue;
    if (avoid.points.length < 3) continue;
    const center = avoid.points.reduce(
      (acc, p) => ({
        x: acc.x + p.x / avoid.points.length,
        y: acc.y + p.y / avoid.points.length,
      }),
      { x: 0, y: 0 },
    );
    const g = enuToLngLat(center.x, center.y, origin);
    const base = Math.max(0, avoid.baseAltM ?? 0);
    const height = Math.max(0, avoid.heightM ?? (zoneKindOf(avoid) === "inclusion" ? 120 : 15));
    const visualTop = Math.max(height, 2);
    const selected = selection?.kind === "avoid" && selection.id === avoid.id;
    const heightColor = zoneKindOf(avoid) === "inclusion" ? "--success" : "--destructive";
    viewer.entities.add({
      id: `ms-avoid-z-${avoid.id}`,
      show: selected,
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArrayHeights([
          g.lng,
          g.lat,
          renderedHeight({ x: center.x, y: center.y, z: base + 0.2 }),
          g.lng,
          g.lat,
          renderedHeight({
            x: center.x,
            y: center.y,
            z: base + Math.max(visualTop, 0.2),
          }),
        ]),
        width: 2,
        material: cssColor(heightColor, 0.9),
        arcType: Cesium.ArcType.NONE,
      },
    });
    viewer.entities.add({
      id: `ms-avoid-height-${avoid.id}`,
      show: selected,
      position: Cesium.Cartesian3.fromDegrees(
        g.lng,
        g.lat,
        renderedHeight({
          x: center.x,
          y: center.y,
          z: base + Math.max(visualTop, 0.4),
        }),
      ),
      point: {
        pixelSize: 14,
        color: cssColor(heightColor, 1),
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 2,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: `${distanceToDisplay(height, preferences.unitSystem).toFixed(1)} ${distanceUnit(preferences.unitSystem)}`,
        font: "600 11px sans-serif",
        fillColor: Cesium.Color.WHITE,
        pixelOffset: new Cesium.Cartesian2(0, -20),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
  }
}
