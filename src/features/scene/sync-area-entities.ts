import {
  generateAreaScan,
  generateAreaTraversal,
  getAreaFlightAltitudeM,
  missionOrigin,
  zoneKindOf,
} from "@/domain/mission-model";
import {
  enuToLngLat,
  MAX_AREA_DISTANCE_LABELS_PER_AREA,
  ROUTE_DISTANCE_LABEL_DETAIL_DISTANCE_M,
  missionDroneForAssignment,
  missionDroneIdentityColor,
} from "./mission-scene-helpers";
import { resolveMissionBlockCameraProfile } from "@/shared/drone-camera";
import type { AreaEntityContext } from "./committed-entity-context";
import { missionAreaRenderedHeight, missionGroundElevation, missionRenderedHeight } from "./mission-ground-elevation";
import { pruneZoneContactSurfaces } from "./zone-contact-surface";
import { readMissionDesignPreferences } from "@/shared/mission-design-preferences";
import { formatDistance } from "@/shared/measurement-units";
import { addAreaWaypointGroundGuides } from "./area-waypoint-ground-guides";
import { pruneExclusionVolumePrimitives, renderPlacedAvoidVolume } from "./exclusion-volume-mesh";
import { buildNoLandingCartesians } from "./zone-surface-render";
import { buildDrapedZoneWall, buildZoneRingPositions, sampleZoneWorldHeights } from "./zone-contact-surface";
import { syncAvoidHeightHandles } from "./exclusion-avoid-handles";

/** Add Area/zone boundaries, scan lanes, and selected vertical handles. */
export function addAreaAndAvoidEntities({
  viewer,
  Cesium,
  mission,
  origin,
  cssColor,
  selection,
  showAreaSurface,
  areaVisualVersion = "current",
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
    shape?: "polygon" | "cylinder",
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
    const followsGround = false;
    // Every zone drawn over a 3D World follows its mesh at the footprint.
    // Keep Area terrain rendering and the No landing special case, while
    // extending terrain sampling to Exclusion and Inclusion volumes.
    const isCylinder = shape === "cylinder";
    const noLanding = kind === "avoid" && zoneKind === "noLanding";
    const followsTerrain =
      !isCylinder &&
      (kind === "area" ||
        (!noLanding && zoneKind !== "inclusion" && kind === "avoid" && hasVerticalVolume && worldModelActive));
    const drapedVolume = !isCylinder && kind === "avoid" && hasVerticalVolume && worldModelActive;
    const sampleWorldBatch = (points: { x: number; y: number }[]) =>
      sampleZoneWorldHeights(
        viewer,
        Cesium,
        origin,
        points,
        worldModelActive && followsTerrain,
        worldModelSurfaceKey,
        mission.worldType,
      );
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
        const steps = Math.max(1, Math.min(24, Math.ceil(dist / 3)));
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
    const batchSamples = noLanding
      ? [null]
      : isCylinder
        ? [sampleWorldBatch([terrainCenter])[0] ?? null]
        : followsTerrain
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
    const terrainRingHeights = (offset: number, close = false) =>
      buildZoneRingPositions(
        Cesium,
        origin,
        activeTerrainRing,
        activeTerrainRing.map((_, index) => (resolvedHeights[index] ?? terrainBase) + terrainBaseOffset + offset),
        close,
      );
    const drapedWall = drapedVolume
      ? buildDrapedZoneWall(
          Cesium,
          origin,
          activeTerrainRing,
          resolvedHeights.map((height) => height ?? terrainBase),
          terrainBase,
          surfaceOffset,
          volumeBase + height,
        )
      : null;
    const noLandingPoints = noLanding
      ? (mission.avoids.find((zone) => zone.id === id)?.points as { x: number; y: number; z?: number }[] | undefined)
      : undefined;
    const noLandingCartesians = noLandingPoints
      ? buildNoLandingCartesians(
          Cesium,
          origin,
          noLandingPoints,
          (point) => missionRenderedHeight(viewer, Cesium, mission, origin, { ...point, z: 0 }),
          worldModelActive,
        )
      : undefined;
    const polygonHierarchy = noLandingCartesians
      ? new Cesium.PolygonHierarchy(noLandingCartesians)
      : followsTerrain
        ? terrainRingHeights(surfaceOffset)
        : Cesium.Cartesian3.fromDegreesArray(deg);
    const zoneMaterial = identityColor
      ? identityColor.withAlpha(selected ? 0.4 : 0.18)
      : cssColor(areaUnassigned ? "--muted-foreground" : colorToken, selected ? 0.4 : 0.18);
    const hasContactSurface = false;
    viewer.entities.add({
      id: `ms-${kind}-${id}`,
      name: label,
      polygon: {
        hierarchy: polygonHierarchy,
        ...(followsTerrain || noLanding ? { perPositionHeight: true } : { height: volumeBase }),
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
    const ringHeights = (heightM: number) =>
      buildZoneRingPositions(
        Cesium,
        origin,
        ring,
        ring.map(() => heightM),
        true,
      );
    const outlineColor = identityColor ?? cssColor(areaUnassigned ? "--muted-foreground" : colorToken, 1);
    const outlineMaterial = areaUnassigned
      ? new Cesium.PolylineDashMaterialProperty({ color: outlineColor })
      : outlineColor;
    viewer.entities.add({
      id: `ms-${kind}-outline-${id}`,
      polyline: {
        positions: noLandingCartesians
          ? [...noLandingCartesians, noLandingCartesians[0]!]
          : followsTerrain
            ? terrainRingHeights(surfaceOffset, true)
            : ringHeights(volumeBase),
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
    // Keep legacy 2D Areas at Recon altitude so their plane stays with scan points.
    const areaRenderAltitude =
      mission.worldType === "2D" ? getAreaFlightAltitudeM(area, mission.takeoffAltM, "2D") : (area.baseAltM ?? 0);
    if (areaVisualVersion === "legacy" && (mission.worldType !== "2D" || showAreaSurface)) {
      zoneEntity("area", area.id, area.label, area.points, undefined, areaRenderAltitude, undefined, area.shape);
    }
  }
  const activePlacedVolumeIds = new Set<string>();
  for (const avoid of mission.avoids) {
    if (avoid.placement) {
      const color = cssColor(zoneKindOf(avoid) === "inclusion" ? "--success" : "--destructive", 0.8);
      const outline = color;
      if (
        renderPlacedAvoidVolume(
          viewer,
          Cesium,
          missionOrigin(mission),
          avoid,
          selection?.kind === "avoid" && selection.id === avoid.id,
          color,
          outline,
          activePlacedVolumeIds,
        )
      ) {
        continue;
      }
    }
    zoneEntity(
      "avoid",
      avoid.id,
      avoid.label,
      avoid.points,
      avoid.heightM ?? 15,
      avoid.baseAltM ?? 0,
      zoneKindOf(avoid),
      avoid.shape,
    );
  }
  pruneExclusionVolumePrimitives(viewer, "exclusion-volume-committed", activePlacedVolumeIds);
  pruneZoneContactSurfaces(viewer, "zone-contact-committed", activeContactSurfaceIds);

  // Render serpentine scan lanes and their generated traversal labels.
  for (const area of mission.areas) {
    const cameraProfile = resolveMissionBlockCameraProfile(mission, area.assignedDroneId);
    const stored = area.scanLines;
    const lanes = area.reconnaissance?.enabled
      ? generateAreaScan(area, cameraProfile)
      : stored && stored.length > 0
        ? stored
        : generateAreaScan(area, cameraProfile);
    const areaRenderedHeight = (point: { x: number; y: number; z: number }) =>
      missionAreaRenderedHeight(viewer, Cesium, mission, origin, area, point);
    const assignedDrone = missionDroneForAssignment(mission, area.assignedDroneId);
    const areaUnassigned = area.assignedDroneId === null || (area.assignedDroneId !== undefined && !assignedDrone);
    const laneColor =
      missionDroneIdentityColor(Cesium, mission, area.assignedDroneId, 0.7) ??
      cssColor(areaUnassigned ? "--muted-foreground" : "--primary", 0.7);
    const laneMaterial = areaUnassigned ? new Cesium.PolylineDashMaterialProperty({ color: laneColor }) : laneColor;
    const areaWaypoints = mission.waypoints
      .filter((waypoint) => waypoint.generatedByArea === area.id)
      .sort((a, b) => a.seq - b.seq);
    if (preferences.showAreaWaypointGroundGuides && areaVisualVersion === "current") {
      addAreaWaypointGroundGuides({
        viewer,
        Cesium,
        mission,
        origin,
        area,
        worldModelActive,
        renderedHeight: areaRenderedHeight,
      });
    }
    const laneAlt = areaWaypoints[0]?.z ?? getAreaFlightAltitudeM(area, mission.takeoffAltM, mission.worldType ?? "3D");
    const traversal = generateAreaTraversal(area, lanes);
    if (preferences.showAreaScanLanes && traversal.length >= 2) {
      const flat: number[] = [];
      for (const p of traversal) {
        if (!p) continue;
        const g = enuToLngLat(p.x, p.y, origin);
        flat.push(
          g.lng,
          g.lat,
          areaRenderedHeight({
            x: p.x,
            y: p.y,
            z: areaWaypoints.find((waypoint) => Math.hypot(waypoint.x - p.x, waypoint.y - p.y) <= 0.05)?.z ?? laneAlt,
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
      // Label sampled traversal legs without overloading dense scan routes.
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
        const altitudeAt = (point: { x: number; y: number }) =>
          areaWaypoints.find((waypoint) => Math.hypot(waypoint.x - point.x, waypoint.y - point.y) <= 0.05)?.z ??
          laneAlt;
        const labelAlt = (altitudeAt(a) + altitudeAt(b)) / 2;
        viewer.entities.add({
          id: `ms-area-len-${area.id}-${i}`,
          position: Cesium.Cartesian3.fromDegrees(g.lng, g.lat, areaRenderedHeight({ ...mid, z: labelAlt })),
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

  syncAvoidHeightHandles({ viewer, Cesium, mission, origin, selection, cssColor, preferences, renderedHeight });
}
