import type { Viewer } from "cesium";
import type { StudioMission } from "@/domain/mission-model";
import { terrainCoverage } from "@/domain/terrain-coverage";
import { missionOrigin } from "@/domain/mission-model";
import { enuToLngLat, safeColor, themeColor, type SceneToken } from "./mission-scene-helpers";
import { sampleMissionTerrainElevation, syncMapSpaceTerrainProvider } from "./mapspace-terrain-provider";
import { WORLD_TERRAIN_FIXTURES } from "./world-terrain-fixtures";
import { createWorldBaselineGridSegments } from "./world-baseline-grid";

type CesiumNS = typeof import("cesium");
export type WorldTerrainTriangle = readonly [
  import("cesium").Cartesian3,
  import("cesium").Cartesian3,
  import("cesium").Cartesian3,
];

function drawImportedTerrain(Cesium: CesiumNS, mission: StudioMission): WorldTerrainTriangle[] {
  const terrain = mission.terrainLayer;
  if (!terrain || terrain.gridSize < 2) return [];
  const origin = missionOrigin(mission);
  const size = terrain.gridSize;
  const stride = Math.max(1, Math.ceil((size - 1) / 16));
  const indices = Array.from({ length: size - 1 }, (_, index) => index).filter((index) => index % stride === 0);
  if (indices.at(-1) !== size - 1) indices.push(size - 1);
  const centerX = (terrain.center.lon - origin.lng) * 111_320 * Math.cos((origin.lat * Math.PI) / 180);
  const centerY = (terrain.center.lat - origin.lat) * 111_320;
  const sampleSpacing = terrain.widthM / (size - 1);
  const vertices = indices.map((row) =>
    indices.map((column) => {
      const elevation = terrain.elevationsM[row * size + column] ?? terrain.baseElevationM;
      const x = centerX - terrain.widthM / 2 + column * sampleSpacing;
      const y = centerY + terrain.widthM / 2 - row * sampleSpacing;
      const geo = enuToLngLat(x, y, origin);
      const groundElevation = sampleMissionTerrainElevation(Cesium, terrain, geo.lng, geo.lat);
      return {
        elevation,
        point: Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, groundElevation),
      };
    }),
  );
  const triangles: WorldTerrainTriangle[] = [];
  for (let row = 0; row < indices.length - 1; row += 1) {
    for (let column = 0; column < indices.length - 1; column += 1) {
      const lowerLeft = vertices[row + 1]?.[column];
      const lowerRight = vertices[row + 1]?.[column + 1];
      const upperRight = vertices[row]?.[column + 1];
      const upperLeft = vertices[row]?.[column];
      if (!lowerLeft || !lowerRight || !upperRight || !upperLeft) continue;
      triangles.push(
        [lowerLeft.point, lowerRight.point, upperRight.point],
        [lowerLeft.point, upperRight.point, upperLeft.point],
      );
    }
  }
  return triangles;
}

/** Rebuilds the committed World surface and local grid. */
export function syncWorldTerrain(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  worldModelActive = false,
): WorldTerrainTriangle[] {
  syncMapSpaceTerrainProvider(viewer, Cesium, mission.terrainLayer);
  const origin = missionOrigin(mission);
  const cssColor = (varName: SceneToken, alpha: number): import("cesium").Color =>
    safeColor(Cesium, themeColor(varName), varName, alpha);
  const worldTerrainTriangles: WorldTerrainTriangle[] = [];
  // Ground grid (mock studio floor): two alternating-direction strips.
  // Alternating keeps every connector to a 10 m edge tick; a naive
  // pair-per-line strip draws long frame-crossing diagonals, and many
  // per-line entities starved primitive construction (see handback).
  const strip = (horiz: boolean): import("cesium").Cartesian3[] => {
    const pts: import("cesium").Cartesian3[] = [];
    let flip = false;
    const at = (g: number): [number, number, number, number] =>
      horiz ? [flip ? 120 : -120, g, flip ? -120 : 120, g] : [g, flip ? 120 : -120, g, flip ? -120 : 120];
    for (let g = -120; g <= 120; g += 10) {
      const [x1, y1, x2, y2] = at(g);
      const a = enuToLngLat(x1, y1, origin);
      const b = enuToLngLat(x2, y2, origin);
      pts.push(Cesium.Cartesian3.fromDegrees(a.lng, a.lat, 0.05));
      pts.push(Cesium.Cartesian3.fromDegrees(b.lng, b.lat, 0.05));
      flip = !flip;
    }
    return pts;
  };
  if (!worldModelActive && mission.worldType !== "2D" && mission.world === "Blank space") {
    const gridMat = cssColor("--muted-foreground", 0.22);
    viewer.entities.add({
      id: "ms-grid-x",
      polyline: {
        positions: strip(true),
        width: 1,
        material: gridMat,
        arcType: Cesium.ArcType.NONE,
      },
    });
    viewer.entities.add({
      id: "ms-grid-y",
      polyline: {
        positions: strip(false),
        width: 1,
        material: gridMat,
        arcType: Cesium.ArcType.NONE,
      },
    });
  }

  // The World editor's GridHelper is a fixed scene reference outside the
  // calibrated GLB group. Keep it at the mission ENU origin and baseline.
  // Retain this reference layer internally without displaying it in Plan.
  if (worldModelActive && mission.worldType !== "2D") {
    const worldFrame = Cesium.Transforms.eastNorthUpToFixedFrame(
      Cesium.Cartesian3.fromDegrees(origin.lng, origin.lat, 0),
    );
    const normalGrid = Cesium.Color.fromCssColorString("#344653");
    const centerGrid = Cesium.Color.fromCssColorString("#657b8b");
    createWorldBaselineGridSegments().forEach((segment, index) => {
      const toWorld = (point: readonly [number, number, number]) =>
        Cesium.Matrix4.multiplyByPoint(
          worldFrame,
          new Cesium.Cartesian3(point[0], point[1], point[2]),
          new Cesium.Cartesian3(),
        );
      viewer.entities.add({
        id: `ms-grid-world-${index}`,
        show: false,
        polyline: {
          positions: [toWorld(segment.start), toWorld(segment.end)],
          width: 1,
          material: segment.offsetM === 0 ? centerGrid : normalGrid,
          arcType: Cesium.ArcType.NONE,
        },
      });
    });
  }

  // Non-blank legacy 3D Worlds use local hard-coded elevation fixtures.
  // Sample only the current globe terrain when available; ellipsoid-only
  // scenes fall back to zero. This keeps synthetic relief above the visible
  // ground without installing or requesting a terrain provider.
  if (mission.terrainLayer) {
    const coverage = terrainCoverage(mission);
    if (coverage) {
      const [west, south, east, north] = mission.terrainLayer.bbox;
      const validBbox = [west, south, east, north].every(Number.isFinite) && west < east && south < north;
      const corners = validBbox
        ? ([
            [west, south],
            [east, south],
            [east, north],
            [west, north],
            [west, south],
          ] as const)
        : (
            [
              [-coverage.radius, -coverage.radius],
              [coverage.radius, -coverage.radius],
              [coverage.radius, coverage.radius],
              [-coverage.radius, coverage.radius],
              [-coverage.radius, -coverage.radius],
            ] as const
          ).map(([x, y]) => {
            const geo = enuToLngLat(coverage.center.x + x, coverage.center.y + y, origin);
            return [geo.lng, geo.lat] as const;
          });
      const borderHeight =
        (Number.isFinite(mission.terrainLayer.baseElevationM) ? mission.terrainLayer.baseElevationM : 0) + 1;
      const positions = corners.flatMap(([startLng, startLat], edgeIndex) => {
        const [endLng, endLat] = corners[edgeIndex + 1] ?? [startLng, startLat];
        if (edgeIndex >= corners.length - 1) return [];
        return Array.from({ length: 16 }, (_, segment) => {
          const t = segment / 16;
          return Cesium.Cartesian3.fromDegrees(
            startLng + (endLng - startLng) * t,
            startLat + (endLat - startLat) * t,
            borderHeight,
          );
        });
      });
      const [closeLng, closeLat] = corners[0];
      positions.push(Cesium.Cartesian3.fromDegrees(closeLng, closeLat, borderHeight));
      viewer.entities.add({
        id: "ms-terrain-coverage",
        polyline: {
          positions,
          width: 2,
          material: cssColor(coverage.exceeded ? "--destructive" : "--primary", 0.45),
          arcType: Cesium.ArcType.NONE,
        },
      });
    }
    worldTerrainTriangles.push(...drawImportedTerrain(Cesium, mission));
  } else if (!worldModelActive && mission.worldType !== "2D" && mission.world !== "Blank space") {
    const terrain = WORLD_TERRAIN_FIXTURES[mission.world];
    const rows = terrain?.elevationsM;
    const rowCount = rows?.length ?? 0;
    const columnCount = rows?.[0]?.length ?? 0;
    if (terrain && rowCount > 1 && columnCount > 1 && rows?.every((row) => row.length === columnCount)) {
      const maxElevation = Math.max(...rows.flat());
      const terrainTint = safeColor(Cesium, terrain.tint, "--muted-foreground", 1);
      const lowTint = Cesium.Color.fromCssColorString("#456e54");
      const highTint = Cesium.Color.fromCssColorString("#dfb66d");
      const centerX = mission.spawn.x - ((columnCount - 1) * terrain.sampleSpacingM) / 2;
      const centerY = mission.spawn.y - ((rowCount - 1) * terrain.sampleSpacingM) / 2;
      // Keep the relief inside the default overview camera frustum. Values
      // are relative to the local surface, not absolute altitude.
      const verticalScale = 2;
      const vertexPositions = rows.map((samples, rowIndex) =>
        samples.map((relativeHeight, columnIndex) => {
          const x = centerX + columnIndex * terrain.sampleSpacingM;
          const y = centerY + (rowCount - 1 - rowIndex) * terrain.sampleSpacingM;
          const geo = enuToLngLat(x, y, origin);
          const sampledGround = viewer.scene.globe.getHeight(Cesium.Cartographic.fromDegrees(geo.lng, geo.lat)) ?? 0;
          const height = Math.max(0, sampledGround) + 3 + relativeHeight * verticalScale;
          return Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, height);
        }),
      );
      for (let row = 0; row < rowCount - 1; row += 1) {
        for (let column = 0; column < columnCount - 1; column += 1) {
          const lowerRow = vertexPositions[row + 1];
          const upperRow = vertexPositions[row];
          const lowerLeft = lowerRow?.[column];
          const lowerRight = lowerRow?.[column + 1];
          const upperRight = upperRow?.[column + 1];
          const upperLeft = upperRow?.[column];
          const lowerSamples = rows[row + 1];
          const upperSamples = rows[row];
          const sampleLowerLeft = lowerSamples?.[column];
          const sampleLowerRight = lowerSamples?.[column + 1];
          const sampleUpperRight = upperSamples?.[column + 1];
          const sampleUpperLeft = upperSamples?.[column];
          if (
            !lowerLeft ||
            !lowerRight ||
            !upperRight ||
            !upperLeft ||
            sampleLowerLeft === undefined ||
            sampleLowerRight === undefined ||
            sampleUpperRight === undefined ||
            sampleUpperLeft === undefined
          )
            continue;
          const corners = [lowerLeft, lowerRight, upperRight, upperLeft];
          worldTerrainTriangles.push([lowerLeft, lowerRight, upperRight], [lowerLeft, upperRight, upperLeft]);
          const relativeHeights = [sampleLowerLeft, sampleLowerRight, sampleUpperRight, sampleUpperLeft];
          const cellMean = relativeHeights.reduce((sum, value) => sum + value, 0) / relativeHeights.length;
          const intensity = maxElevation > 0 ? cellMean / maxElevation : 0;
          const material = Cesium.Color.lerp(
            lowTint,
            highTint,
            Math.max(0, Math.min(1, intensity)),
            new Cesium.Color(),
          );
          const cellTint = Cesium.Color.lerp(material, terrainTint, 0.12, new Cesium.Color()).withAlpha(0.48);
          viewer.entities.add({
            id: `ms-world-terrain-${row}-${column}`,
            name: `${terrain.label} elevation surface`,
            description: terrain.description,
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy(corners),
              perPositionHeight: true,
              material: cellTint,
              outline: false,
            },
          });
        }
      }
      // Elevation-following grid makes the synthetic slopes readable from
      // the normal oblique camera. Polylines also avoid translucent seams
      // between independently triangulated cell polygons.
      const contourColor = terrainTint.withAlpha(0.9);
      for (let row = 0; row < rowCount; row += 1) {
        viewer.entities.add({
          id: `ms-world-terrain-row-${row}`,
          name: `${terrain.label} elevation contour`,
          polyline: {
            positions: vertexPositions[row],
            width: 2,
            material: contourColor,
            arcType: Cesium.ArcType.NONE,
          },
        });
      }
      for (let column = 0; column < columnCount; column += 1) {
        viewer.entities.add({
          id: `ms-world-terrain-column-${column}`,
          name: `${terrain.label} elevation contour`,
          polyline: {
            positions: vertexPositions.flatMap((row) => {
              const point = row[column];
              return point ? [point] : [];
            }),
            width: 2,
            material: contourColor,
            arcType: Cesium.ArcType.NONE,
          },
        });
      }
    }
  }

  return worldTerrainTriangles;
}
