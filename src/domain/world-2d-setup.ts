import { DEFAULT_MISSION_ORIGIN, type GeoOrigin, type MissionTerrainLayer } from "./mission-types";

export type World2DCoordinateField = "lat" | "lng";

export type World2DCoordinateValidation =
  | { valid: true; origin: GeoOrigin; errors: {} }
  | { valid: false; errors: Partial<Record<World2DCoordinateField, string>> };

export interface World2DGeographicCenter {
  lat: number;
  lon: number;
}

export type World2DIndependentTerrain =
  | { source: "none" }
  | { source: "flat" }
  | { source: "upload"; layer: MissionTerrainLayer }
  | {
      source: "gedtm30";
      layer: MissionTerrainLayer;
      coverageId: string;
      preparedOrigin: GeoOrigin;
      radiusM: number;
    };

export type World2DActiveTerrain =
  | { source: "none" }
  | { source: "flat" }
  | { source: "upload"; layer: MissionTerrainLayer }
  | { source: "gedtm30"; layer: MissionTerrainLayer; coverageId: string }
  | { source: "map-dem"; layer: MissionTerrainLayer };

export interface World2DTerrainResolution {
  active: World2DActiveTerrain;
  satisfied: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidAttribution(value: unknown): value is GeoOrigin["attribution"] {
  if (value === undefined) return true;
  if (!isRecord(value) || typeof value.label !== "string" || !value.label.trim()) return false;
  if (typeof value.href !== "string") return false;
  try {
    return new URL(value.href).protocol === "https:";
  } catch {
    return false;
  }
}

/** Validate a canonical origin accepted by the World 2D location fields. */
export function isValidWorld2DOrigin(value: unknown): value is GeoOrigin {
  return (
    isRecord(value) &&
    typeof value.lat === "number" &&
    Number.isFinite(value.lat) &&
    value.lat >= -85 &&
    value.lat <= 85 &&
    typeof value.lng === "number" &&
    Number.isFinite(value.lng) &&
    value.lng >= -180 &&
    value.lng <= 180 &&
    isValidAttribution(value.attribution)
  );
}

function copyOrigin(value: GeoOrigin): GeoOrigin {
  return {
    lat: value.lat,
    lng: value.lng,
    ...(value.attribution ? { attribution: { ...value.attribution } } : {}),
  };
}

function parseDecimalDraft(value: string): number | null {
  const draft = value.trim();
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/u.test(draft)) return null;
  const parsed = Number(draft);
  return Number.isFinite(parsed) ? parsed : null;
}

function roundCoordinate(value: number): number {
  const rounded = Number(value.toFixed(6));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Validate string drafts independently and return a six-decimal WGS84 origin. */
export function validateWorld2DCoordinateDrafts(
  latitudeDraft: string,
  longitudeDraft: string,
): World2DCoordinateValidation {
  const latitude = parseDecimalDraft(latitudeDraft);
  const longitude = parseDecimalDraft(longitudeDraft);
  const errors: Partial<Record<World2DCoordinateField, string>> = {};

  if (latitude === null) errors.lat = "Enter a decimal latitude.";
  else if (latitude < -85 || latitude > 85) errors.lat = "Latitude must be between -85 and 85.";
  if (longitude === null) errors.lng = "Enter a decimal longitude.";
  else if (longitude < -180 || longitude > 180) errors.lng = "Longitude must be between -180 and 180.";

  if (Object.keys(errors).length > 0) return { valid: false, errors };
  return {
    valid: true,
    origin: { lat: roundCoordinate(latitude as number), lng: roundCoordinate(longitude as number) },
    errors: {},
  };
}

function originFromCenter(value: unknown): GeoOrigin | null {
  if (!isRecord(value)) return null;
  const { lat, lon } = value;
  if (
    typeof lat !== "number" ||
    !Number.isFinite(lat) ||
    lat < -85 ||
    lat > 85 ||
    typeof lon !== "number" ||
    !Number.isFinite(lon) ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }
  return { lat, lng: lon };
}

/** Prefer an explicit user location, then a selected scene, then active DEM. */
export function resolveWorld2DOrigin(
  userSelectedOrigin: unknown,
  selectedSceneCenter: World2DGeographicCenter | null,
  activeDemCenter: World2DGeographicCenter | null,
): GeoOrigin {
  if (isValidWorld2DOrigin(userSelectedOrigin)) return copyOrigin(userSelectedOrigin);
  return (
    originFromCenter(selectedSceneCenter) ??
    originFromCenter(activeDemCenter) ??
    copyOrigin(DEFAULT_MISSION_ORIGIN)
  );
}

/** Restore an origin from persisted values using the documented precedence. */
export function restoreWorld2DOrigin(
  savedSnapshotOrigin: unknown,
  libraryOrigin: unknown,
  legacySceneCenter: World2DGeographicCenter | null,
  activeTerrainCenter: World2DGeographicCenter | null,
): GeoOrigin {
  if (isValidWorld2DOrigin(savedSnapshotOrigin)) return copyOrigin(savedSnapshotOrigin);
  if (isValidWorld2DOrigin(libraryOrigin)) return copyOrigin(libraryOrigin);
  return (
    originFromCenter(legacySceneCenter) ??
    originFromCenter(activeTerrainCenter) ??
    copyOrigin(DEFAULT_MISSION_ORIGIN)
  );
}

/** Return the finite bilinear elevation sample at a World 2D origin, or null. */
export function sampleWorld2DTerrainAtOrigin(layer: unknown, origin: unknown): number | null {
  if (!isValidWorld2DOrigin(origin) || !isRecord(layer)) return null;
  const bounds = layer.bbox;
  const gridSize = layer.gridSize;
  const elevations = layer.elevationsM;
  if (
    !Array.isArray(bounds) ||
    bounds.length !== 4 ||
    !bounds.every((entry) => typeof entry === "number" && Number.isFinite(entry)) ||
    typeof gridSize !== "number" ||
    !Number.isInteger(gridSize) ||
    gridSize < 2 ||
    gridSize > 512 ||
    !Array.isArray(elevations) ||
    elevations.length !== gridSize * gridSize
  ) {
    return null;
  }

  const [west, south, east, north] = bounds as [number, number, number, number];
  if (
    west < -180 ||
    east > 180 ||
    south < -90 ||
    north > 90 ||
    west >= east ||
    south >= north ||
    origin.lng < west ||
    origin.lng > east ||
    origin.lat < south ||
    origin.lat > north
  ) {
    return null;
  }

  const last = gridSize - 1;
  const column = ((origin.lng - west) / (east - west)) * last;
  const row = ((north - origin.lat) / (north - south)) * last;
  const column0 = Math.min(last, Math.floor(column));
  const row0 = Math.min(last, Math.floor(row));
  const column1 = Math.min(last, column0 + 1);
  const row1 = Math.min(last, row0 + 1);
  const sample = (sampleRow: number, sampleColumn: number): number | null => {
    const value = elevations[sampleRow * gridSize + sampleColumn];
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const northWest = sample(row0, column0);
  const northEast = sample(row0, column1);
  const southWest = sample(row1, column0);
  const southEast = sample(row1, column1);
  if (northWest === null || northEast === null || southWest === null || southEast === null) return null;

  const columnWeight = column - column0;
  const rowWeight = row - row0;
  const northHeight = northWest * (1 - columnWeight) + northEast * columnWeight;
  const southHeight = southWest * (1 - columnWeight) + southEast * columnWeight;
  const elevation = northHeight * (1 - rowWeight) + southHeight * rowWeight;
  return Number.isFinite(elevation) ? elevation : null;
}

function isMatchingGedtm30Terrain(
  candidate: Extract<World2DIndependentTerrain, { source: "gedtm30" }>,
  origin: GeoOrigin,
  radiusM: number,
): boolean {
  const { layer, coverageId, preparedOrigin } = candidate;
  return (
    typeof coverageId === "string" &&
    /^gedtm30-.+\.tif$/iu.test(coverageId) &&
    layer.sourceFileName === coverageId &&
    layer.sourceName === "GEDTM30 v20250611" &&
    isValidWorld2DOrigin(preparedOrigin) &&
    preparedOrigin.lat === origin.lat &&
    preparedOrigin.lng === origin.lng &&
    candidate.radiusM === radiusM &&
    Math.abs(layer.center.lat - origin.lat) <= 1e-5 &&
    Math.abs(layer.center.lon - origin.lng) <= 1e-5 &&
    Math.abs(layer.widthM - radiusM * 2) <= 1
  );
}

/** Resolve the single active terrain state; a map DEM always masks the independent choice. */
export function resolveWorld2DTerrainState(
  selectedMapDem: MissionTerrainLayer | null,
  independentTerrain: World2DIndependentTerrain,
  origin: GeoOrigin,
  radiusM: number,
): World2DTerrainResolution {
  if (selectedMapDem) {
    return {
      active: { source: "map-dem", layer: selectedMapDem },
      satisfied: sampleWorld2DTerrainAtOrigin(selectedMapDem, origin) !== null,
    };
  }

  if (independentTerrain.source === "flat") return { active: { source: "flat" }, satisfied: true };
  if (independentTerrain.source === "upload") {
    const valid = sampleWorld2DTerrainAtOrigin(independentTerrain.layer, origin) !== null;
    return valid
      ? { active: { source: "upload", layer: independentTerrain.layer }, satisfied: true }
      : { active: { source: "none" }, satisfied: false };
  }
  if (independentTerrain.source === "gedtm30") {
    const valid =
      isMatchingGedtm30Terrain(independentTerrain, origin, radiusM) &&
      sampleWorld2DTerrainAtOrigin(independentTerrain.layer, origin) !== null;
    return valid
      ? {
          active: {
            source: "gedtm30",
            layer: independentTerrain.layer,
            coverageId: independentTerrain.coverageId,
          },
          satisfied: true,
        }
      : { active: { source: "none" }, satisfied: false };
  }
  return { active: { source: "none" }, satisfied: false };
}

export interface World2DNextEligibilityInput {
  origin: unknown;
  hasCoordinateError: boolean;
  importPending: boolean;
  datasetPending: boolean;
  uploadPending: boolean;
  preparePending: boolean;
  savePending: boolean;
  terrain: World2DTerrainResolution;
}

/** Evaluate only the World 2D Next blockers; feature-extent misses are informational. */
export function isWorld2DNextEligible(input: World2DNextEligibilityInput): boolean {
  return (
    isValidWorld2DOrigin(input.origin) &&
    !input.hasCoordinateError &&
    !input.importPending &&
    !input.datasetPending &&
    !input.uploadPending &&
    !input.preparePending &&
    !input.savePending &&
    input.terrain.satisfied
  );
}

/** Only work from the newest request generation may be accepted. */
export function isCurrentWorld2DGeneration(requestGeneration: number, currentGeneration: number): boolean {
  return (
    Number.isSafeInteger(requestGeneration) &&
    Number.isSafeInteger(currentGeneration) &&
    requestGeneration >= 0 &&
    currentGeneration >= 0 &&
    requestGeneration === currentGeneration
  );
}
