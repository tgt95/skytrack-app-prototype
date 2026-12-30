import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "skytrack-ui/button";
import { FieldDescription, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import type { GeoOrigin, MissionTerrainLayer } from "@/domain/mission-model";
import {
  isCurrentWorld2DGeneration,
  isValidWorld2DOrigin,
  resolveWorld2DTerrainState,
  type World2DIndependentTerrain,
} from "@/domain/world-2d-setup";
import { isMissionTerrainLayer } from "@/features/library/database/mission-layer-validation";
import { saveCoverageTerrain } from "@/features/library/database/world-map-data-store";

const GEDTM30_UNAVAILABLE_MESSAGE = "Couldn't prepare terrain. Check connection and retry.";
const TERRAIN_API_BASE = (import.meta.env.VITE_TERRAIN_API_URL as string | undefined)?.trim().replace(/\/+$/, "") ?? "";
const TERRAIN_PREPARE_URL = TERRAIN_API_BASE ? `${TERRAIN_API_BASE}/api/terrain/prepare` : "/api/terrain/prepare";

export interface Gedtm30TerrainSelectionProps {
  active: boolean;
  disabled: boolean;
  origin: GeoOrigin | null;
  radiusM: number;
  independentTerrain: World2DIndependentTerrain;
  onIndependentTerrainChange: (terrain: World2DIndependentTerrain) => void;
  onRadiusMChange: (radiusM: number) => void;
  onPendingChange: (pending: { preparePending: boolean; savePending: boolean }) => void;
  onAnnounce?: (message: string) => void;
}

function formatRadius(radiusM: number): string {
  if (radiusM >= 1000) {
    const km = radiusM / 1000;
    return `${Number.isInteger(km) ? km : km.toFixed(1)} km`;
  }
  return `${radiusM.toLocaleString()} m`;
}

export function getElevationRange(elevationsM: readonly number[]): { min: number; max: number } | null {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const sample of elevationsM) {
    if (!Number.isFinite(sample)) continue;
    if (sample < min) min = sample;
    if (sample > max) max = sample;
  }
  return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null;
}

export function Gedtm30Attribution() {
  return (
    <p className="m-0 text-xs text-muted-foreground">
      Elevation data:{" "}
      <a
        href="https://doi.org/10.5281/zenodo.15689805"
        target="_blank"
        rel="noreferrer"
        className="text-link underline"
      >
        Ho &amp; Hengl, GEDTM30 v20250611
      </a>{" "}
      ·{" "}
      <a
        href="https://creativecommons.org/licenses/by/4.0/"
        target="_blank"
        rel="noreferrer"
        className="text-link underline"
      >
        CC BY 4.0
      </a>
      . Clipped and resampled to the selected radius; values converted to metres.
    </p>
  );
}

function validateGedtm30Coverage(value: unknown, origin: GeoOrigin, radiusM: number): MissionTerrainLayer {
  if (!isMissionTerrainLayer(value)) throw new Error("Terrain service returned an invalid elevation grid.");
  if (!/^gedtm30-.+\.tif$/iu.test(value.sourceFileName) || value.sourceName !== "GEDTM30 v20250611") {
    throw new Error("Terrain service returned an unexpected elevation source.");
  }
  if (Math.abs(value.center.lat - origin.lat) > 1e-5 || Math.abs(value.center.lon - origin.lng) > 1e-5) {
    throw new Error("Terrain response does not match the selected center. Retry this location.");
  }
  if (Math.abs(value.widthM - radiusM * 2) > 1) {
    throw new Error("Terrain response does not match the selected coverage radius.");
  }
  const [west, south, east, north] = value.bbox;
  if (west < -180 || east > 180 || south < -90 || north > 90 || west >= east || south >= north) {
    throw new Error("Terrain service returned invalid coverage bounds.");
  }
  if (origin.lng < west || origin.lng > east || origin.lat < south || origin.lat > north) {
    throw new Error("Terrain coverage bounds do not contain the selected center.");
  }
  return value;
}

function sameOrigin(left: GeoOrigin | null, right: GeoOrigin | null): boolean {
  return left?.lat === right?.lat && left?.lng === right?.lng;
}

export function Gedtm30TerrainSelection({
  active,
  disabled,
  origin,
  radiusM,
  independentTerrain,
  onIndependentTerrainChange,
  onRadiusMChange,
  onPendingChange,
  onAnnounce,
}: Gedtm30TerrainSelectionProps) {
  const [preparePending, setPreparePending] = useState(false);
  const [savePending, setSavePending] = useState(false);
  const [error, setError] = useState("");
  const generationRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const requestOriginRef = useRef<GeoOrigin | null>(null);
  const requestRadiusRef = useRef<number | null>(null);
  const contextRef = useRef({ active, disabled, origin, radiusM });
  const pendingCallbackRef = useRef(onPendingChange);
  pendingCallbackRef.current = onPendingChange;
  contextRef.current = { active, disabled, origin, radiusM };

  const invalidate = useCallback(() => {
    generationRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
    requestOriginRef.current = null;
    requestRadiusRef.current = null;
    setPreparePending(false);
    setSavePending(false);
  }, []);

  useEffect(() => {
    pendingCallbackRef.current({ preparePending, savePending });
  }, [preparePending, savePending]);

  useEffect(() => {
    const currentOrigin = origin;
    const savedTerrain = independentTerrain;
    if (savedTerrain.source === "gedtm30") {
      const matches =
        currentOrigin !== null &&
        isValidWorld2DOrigin(currentOrigin) &&
        resolveWorld2DTerrainState(null, savedTerrain, currentOrigin, radiusM).satisfied;
      if (!matches) {
        invalidate();
        setError("");
        onIndependentTerrainChange({ source: "none" });
      }
    }

    if (!preparePending) return;
    const requestOrigin = requestOriginRef.current;
    if (!active || disabled || !sameOrigin(currentOrigin, requestOrigin) || radiusM !== requestRadiusRef.current) {
      invalidate();
    }
  }, [active, disabled, origin, radiusM, independentTerrain, preparePending, invalidate, onIndependentTerrainChange]);

  useEffect(
    () => () => {
      generationRef.current += 1;
      controllerRef.current?.abort();
      pendingCallbackRef.current({ preparePending: false, savePending: false });
    },
    [],
  );

  const resolved =
    origin && isValidWorld2DOrigin(origin)
      ? resolveWorld2DTerrainState(null, independentTerrain, origin, radiusM)
      : null;
  const readyLayer =
    resolved?.satisfied === true && resolved.active.source === "gedtm30" ? resolved.active.layer : null;
  const ready = readyLayer !== null;
  const readyRange = readyLayer ? getElevationRange(readyLayer.elevationsM) : null;

  const prepare = async () => {
    if (!active || disabled || !origin || !isValidWorld2DOrigin(origin)) return;
    invalidate();
    setError("");
    onIndependentTerrainChange({ source: "none" });
    const requestOrigin = { ...origin };
    const requestRadiusM = radiusM;
    const generation = generationRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    requestOriginRef.current = requestOrigin;
    requestRadiusRef.current = requestRadiusM;
    setPreparePending(true);
    onAnnounce?.("Preparing terrain.");

    const isCurrent = () => {
      const current = contextRef.current;
      return (
        isCurrentWorld2DGeneration(generation, generationRef.current) &&
        !controller.signal.aborted &&
        current.active &&
        !current.disabled &&
        sameOrigin(current.origin, requestOrigin) &&
        current.radiusM === requestRadiusM
      );
    };

    try {
      let response: Response;
      try {
        response = await fetch(TERRAIN_PREPARE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat: requestOrigin.lat, lng: requestOrigin.lng, radiusMeters: requestRadiusM }),
          signal: controller.signal,
        });
      } catch (caught) {
        if (controller.signal.aborted) throw caught;
        throw new Error(GEDTM30_UNAVAILABLE_MESSAGE);
      }
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
            ? payload.error
            : GEDTM30_UNAVAILABLE_MESSAGE;
        throw new Error(message);
      }
      const layer = validateGedtm30Coverage(payload, requestOrigin, requestRadiusM);
      if (!isCurrent()) return;
      setSavePending(true);
      await saveCoverageTerrain(layer);
      if (!isCurrent()) return;
      onIndependentTerrainChange({
        source: "gedtm30",
        layer,
        coverageId: layer.sourceFileName,
        preparedOrigin: requestOrigin,
        radiusM: requestRadiusM,
      });
      onAnnounce?.("Terrain saved on this device.");
    } catch (caught) {
      if (isCurrent()) {
        setError(caught instanceof Error ? caught.message : GEDTM30_UNAVAILABLE_MESSAGE);
        onAnnounce?.("Terrain could not be prepared.");
      }
    } finally {
      if (isCurrent()) {
        controllerRef.current = null;
        requestOriginRef.current = null;
        requestRadiusRef.current = null;
        setPreparePending(false);
        setSavePending(false);
      }
    }
  };

  const changeRadius = (value: number | readonly number[]) => {
    if (!active || disabled) return;
    const nextRadiusM = Number(Array.isArray(value) ? value[0] : value);
    if (!Number.isFinite(nextRadiusM) || nextRadiusM < 500 || nextRadiusM > 5000 || nextRadiusM % 100 !== 0) return;
    if (nextRadiusM === radiusM) return;
    invalidate();
    setError("");
    onIndependentTerrainChange({ source: "none" });
    onRadiusMChange(nextRadiusM);
  };

  const cancel = () => {
    invalidate();
    setError("");
    onAnnounce?.("Terrain preparation canceled.");
  };

  return (
    <>
      <FieldRoot name="world-2d-gedtm30-radius">
        <FieldLabel id="world-2d-gedtm30-radius-label">Coverage radius: {formatRadius(radiusM)}</FieldLabel>
        <Slider
          aria-labelledby="world-2d-gedtm30-radius-label"
          min={500}
          max={5000}
          step={100}
          value={[radiusM]}
          disabled={!active || disabled}
          onValueChange={changeRadius}
        >
          <SliderControl>
            <SliderTrack>
              <SliderIndicator />
              <SliderThumb />
            </SliderTrack>
          </SliderControl>
        </Slider>
        <FieldDescription>500–5,000 m radius. Default: 2,000 m.</FieldDescription>
      </FieldRoot>
      {!origin || !isValidWorld2DOrigin(origin) ? (
        <p className="m-0 text-sm leading-normal text-muted-foreground">Select a location before preparing terrain.</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          onClick={() => void prepare()}
          disabled={!active || disabled || !origin || !isValidWorld2DOrigin(origin) || preparePending || savePending}
        >
          {preparePending
            ? "Preparing terrain…"
            : error
              ? "Retry terrain"
              : ready
                ? "Update terrain"
                : "Prepare terrain"}
        </Button>
        {preparePending ? (
          <Button type="button" variant="secondary" onClick={cancel}>
            Cancel
          </Button>
        ) : null}
        {ready ? (
          <span role="status" className="text-xs text-success">
            Terrain saved on this device
          </span>
        ) : null}
      </div>
      {readyLayer ? (
        <p className="m-0 text-sm leading-normal text-muted-foreground">
          {Math.round(readyLayer.widthM).toLocaleString()} m coverage · {readyLayer.gridSize} × {readyLayer.gridSize}
          {readyRange ? ` · ${readyRange.min.toFixed(1)} to ${readyRange.max.toFixed(1)} m` : null}
        </p>
      ) : null}
      {error ? (
        <FieldRoot name="world-2d-gedtm30-error">
          <FieldError match={true} role="alert">
            {error}
          </FieldError>
        </FieldRoot>
      ) : null}
      <Gedtm30Attribution />
    </>
  );
}
