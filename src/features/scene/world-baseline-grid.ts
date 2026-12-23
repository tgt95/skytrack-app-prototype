export const WORLD_BASELINE_GRID_EXTENT_M = 100;
export const WORLD_BASELINE_GRID_SPACING_M = 5;
export const WORLD_BASELINE_GRID_ALTITUDE_M = 0.01;

export interface WorldBaselineGridSegment {
  axis: "east-west" | "north-south";
  offsetM: number;
  start: readonly [number, number, number];
  end: readonly [number, number, number];
}

/** World editor's fixed 100 m XY grid, expressed in the mission ENU frame. */
export function createWorldBaselineGridSegments(): WorldBaselineGridSegment[] {
  const halfExtent = WORLD_BASELINE_GRID_EXTENT_M / 2;
  const segments: WorldBaselineGridSegment[] = [];
  for (let offsetM = -halfExtent; offsetM <= halfExtent; offsetM += WORLD_BASELINE_GRID_SPACING_M) {
    segments.push({
      axis: "east-west",
      offsetM,
      start: [-halfExtent, offsetM, WORLD_BASELINE_GRID_ALTITUDE_M],
      end: [halfExtent, offsetM, WORLD_BASELINE_GRID_ALTITUDE_M],
    });
    segments.push({
      axis: "north-south",
      offsetM,
      start: [offsetM, -halfExtent, WORLD_BASELINE_GRID_ALTITUDE_M],
      end: [offsetM, halfExtent, WORLD_BASELINE_GRID_ALTITUDE_M],
    });
  }
  return segments;
}
