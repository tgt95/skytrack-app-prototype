import { useEffect, useRef, useState } from "react";
import { Button } from "skytrack-ui/button";
import { FieldDescription, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Input } from "skytrack-ui/input";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import { Tabs, TabsList, TabsTab } from "skytrack-ui/tabs";
import type { MissionTerrainLayer } from "@/domain/mission-model";
import { isMissionTerrainLayer } from "@/features/library/database/mission-layer-validation";
import { saveCoverageTerrain } from "@/features/library/database/world-map-data-store";
import { WorldOriginMapPicker } from "@/features/library/worlds/world-origin-map-picker";

const DEFAULT_CENTER = { lat: 10.762622, lon: 106.660172 };
const TERRAIN_SERVICE_UNAVAILABLE_MESSAGE =
  "Terrain service is unavailable. Check the dev terminal for startup or dependency guidance, then retry.";

export function canPrepareGedtm30(
  active: boolean,
  disabled: boolean,
  datasetTerrainActive: boolean,
  terrainSource: "" | "gedtm30" | "existing",
) {
  return active && !disabled && !datasetTerrainActive && terrainSource === "gedtm30";
}

function validateCoverage(value: unknown, lat: number, lon: number, radiusMeters: number): MissionTerrainLayer {
  if (!isMissionTerrainLayer(value)) throw new Error("Terrain service returned an invalid elevation grid.");
  if (!/^gedtm30-.+\.tif$/i.test(value.sourceFileName) || value.sourceName !== "GEDTM30 v20250611") {
    throw new Error("Terrain service returned an unexpected elevation source.");
  }
  if (Math.abs(value.center.lat - lat) > 1e-5 || Math.abs(value.center.lon - lon) > 1e-5) {
    throw new Error("Terrain response does not match the selected center. Retry this location.");
  }
  if (Math.abs(value.widthM - radiusMeters * 2) > 1) {
    throw new Error("Terrain response does not match the selected coverage radius.");
  }
  const [west, south, east, north] = value.bbox;
  if (west < -180 || east > 180 || south < -90 || north > 90 || west >= east || south >= north) {
    throw new Error("Terrain service returned invalid coverage bounds.");
  }
  if (value.center.lon < west || value.center.lon > east || value.center.lat < south || value.center.lat > north) {
    throw new Error("Terrain coverage bounds do not contain the selected center.");
  }
  return value;
}

export function WorldStepCoverage({
  terrainSource,
  onTerrainSourceChange,
  datasetTerrainActive,
  disabled,
  onPrepared,
  onBusyChange,
  onBlockingChange,
  active,
  onAnnounce,
}: {
  terrainSource: "" | "gedtm30" | "existing";
  onTerrainSourceChange: (source: "" | "gedtm30" | "existing") => void;
  datasetTerrainActive: boolean;
  disabled: boolean;
  onPrepared: (layer: MissionTerrainLayer | null) => void;
  onBusyChange: (busy: boolean) => void;
  onBlockingChange: (blocked: boolean) => void;
  active: boolean;
  onAnnounce: (message: string) => void;
}) {
  const [lat, setLat] = useState(DEFAULT_CENTER.lat);
  const [lon, setLon] = useState(DEFAULT_CENTER.lon);
  const [latInput, setLatInput] = useState(String(DEFAULT_CENTER.lat));
  const [lonInput, setLonInput] = useState(String(DEFAULT_CENTER.lon));
  const [radiusMeters, setRadiusMeters] = useState(2000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const requestRef = useRef<{ id: number; controller: AbortController } | null>(null);
  const requestId = useRef(0);
  const canPrepareRef = useRef(false);
  canPrepareRef.current = canPrepareGedtm30(active, disabled, datasetTerrainActive, terrainSource);

  useEffect(
    () => () => {
      const pending = requestRef.current;
      requestRef.current = null;
      requestId.current += 1;
      pending?.controller.abort();
      onBusyChange(false);
    },
    [onBusyChange],
  );

  useEffect(() => {
    onBlockingChange(
      datasetTerrainActive ? false : disabled || !terrainSource || (terrainSource === "gedtm30" && !ready),
    );
  }, [datasetTerrainActive, disabled, terrainSource, ready, onBlockingChange]);

  useEffect(() => {
    if (!datasetTerrainActive && !disabled) return;
    const pending = requestRef.current;
    requestRef.current = null;
    requestId.current += 1;
    pending?.controller.abort();
    setBusy(false);
    setError("");
    setReady(false);
    onBusyChange(false);
  }, [datasetTerrainActive, disabled, onBusyChange]);

  useEffect(() => {
    if (active || !requestRef.current) return;
    requestRef.current.controller.abort();
    requestRef.current = null;
    requestId.current += 1;
    setBusy(false);
    onBusyChange(false);
    if (terrainSource === "gedtm30") onBlockingChange(true);
  }, [active]);

  const invalidate = () => {
    requestRef.current?.controller.abort();
    requestRef.current = null;
    requestId.current += 1;
    setBusy(false);
    onBusyChange(false);
    setError("");
    if (ready) onPrepared(null);
    setReady(false);
    if (terrainSource === "gedtm30") onBlockingChange(true);
  };

  const selectCenter = (nextLat: number, nextLon: number) => {
    if (!Number.isFinite(nextLat) || !Number.isFinite(nextLon) || Math.abs(nextLat) > 85 || Math.abs(nextLon) > 180)
      return;
    invalidate();
    setLat(nextLat);
    setLon(nextLon);
    setLatInput(String(nextLat));
    setLonInput(String(nextLon));
  };

  const prepare = async () => {
    if (!canPrepareRef.current) return;
    invalidate();
    const selectedLat = Number(latInput);
    const selectedLon = Number(lonInput);
    if (
      !latInput.trim() ||
      !lonInput.trim() ||
      !Number.isFinite(selectedLat) ||
      !Number.isFinite(selectedLon) ||
      Math.abs(selectedLat) > 85 ||
      Math.abs(selectedLon) > 180
    ) {
      setError("Enter a latitude from −85 to 85 and a longitude from −180 to 180.");
      return;
    }
    setLat(selectedLat);
    setLon(selectedLon);
    const id = ++requestId.current;
    const controller = new AbortController();
    requestRef.current = { id, controller };
    setBusy(true);
    onBusyChange(true);
    setError("");
    try {
      let response: Response;
      try {
        response = await fetch("/api/terrain/prepare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat: selectedLat, lng: selectedLon, radiusMeters }),
          signal: controller.signal,
        });
      } catch (caught) {
        if (controller.signal.aborted) throw caught;
        throw new Error(TERRAIN_SERVICE_UNAVAILABLE_MESSAGE);
      }
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
            ? payload.error
            : TERRAIN_SERVICE_UNAVAILABLE_MESSAGE;
        throw new Error(message);
      }
      const layer = validateCoverage(payload, selectedLat, selectedLon, radiusMeters);
      if (requestRef.current?.id !== id || !canPrepareRef.current) return;
      await saveCoverageTerrain(layer);
      if (requestRef.current?.id !== id || !canPrepareRef.current) return;
      onPrepared(layer);
      setReady(true);
      onBlockingChange(false);
    } catch (caught) {
      if (controller.signal.aborted || requestRef.current?.id !== id) return;
      setError(caught instanceof Error ? caught.message : TERRAIN_SERVICE_UNAVAILABLE_MESSAGE);
      onBlockingChange(true);
    } finally {
      if (requestRef.current?.id === id) {
        requestRef.current = null;
        setBusy(false);
        onBusyChange(false);
      }
    }
  };

  return (
    <section
      className="flex flex-col gap-3 rounded-(--radius) border border-border p-3"
      aria-label="GEDTM30 terrain coverage"
    >
      <div>
        <h3 className="m-0 text-base font-medium text-(--foreground)">Terrain coverage</h3>
        <p className="m-0 mt-1 text-xs text-muted-foreground">
          Choose a center and prepare an elevation grid for this 2D world.
        </p>
      </div>
      <FieldRoot name="terrain-source">
        <FieldLabel id="terrain-source-label">Terrain source</FieldLabel>
        <Tabs
          value={terrainSource}
          aria-labelledby="terrain-source-label"
          onValueChange={(value) => {
            if (value !== "gedtm30" && value !== "existing") return;
            if (disabled) return;
            if (datasetTerrainActive) {
              if (value === "existing") onTerrainSourceChange(value);
              return;
            }
            invalidate();
            onTerrainSourceChange(value);
            setError("");
            if (value === "existing") {
              onBlockingChange(false);
            } else {
              onBlockingChange(true);
            }
          }}
        >
          <TabsList variant="filled">
            <TabsTab value="gedtm30" variant="filled" disabled={disabled || datasetTerrainActive}>
              GEDTM30
            </TabsTab>
            <TabsTab value="existing" variant="filled" disabled={disabled}>
              Imported terrain or none
            </TabsTab>
          </TabsList>
        </Tabs>
        <FieldDescription>
          Choose a source before continuing. The second option preserves imported terrain or continues without an
          additional grid.
        </FieldDescription>
      </FieldRoot>
      {terrainSource === "gedtm30" ? (
        <>
          <div className="relative">
            <WorldOriginMapPicker
              lat={lat}
              lon={lon}
              coverageRadiusM={radiusMeters}
              onSelect={selectCenter}
              onAnnounce={onAnnounce}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FieldRoot name="coverage-latitude">
              <FieldLabel htmlFor="gedtm30-lat">Latitude</FieldLabel>
              <Input
                id="gedtm30-lat"
                type="number"
                min={-85}
                max={85}
                step="0.000001"
                value={latInput}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  invalidate();
                  setLatInput(value);
                  const parsed = Number(value);
                  if (value.trim() && Number.isFinite(parsed) && Math.abs(parsed) <= 85) setLat(parsed);
                }}
                onBlur={() => {
                  const value = Number(latInput);
                  if (latInput.trim() && Number.isFinite(value) && Math.abs(value) <= 85) setLat(value);
                }}
              />
            </FieldRoot>
            <FieldRoot name="coverage-longitude">
              <FieldLabel htmlFor="gedtm30-lon">Longitude</FieldLabel>
              <Input
                id="gedtm30-lon"
                type="number"
                min={-180}
                max={180}
                step="0.000001"
                value={lonInput}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  invalidate();
                  setLonInput(value);
                  const parsed = Number(value);
                  if (value.trim() && Number.isFinite(parsed) && Math.abs(parsed) <= 180) setLon(parsed);
                }}
                onBlur={() => {
                  const value = Number(lonInput);
                  if (lonInput.trim() && Number.isFinite(value) && Math.abs(value) <= 180) setLon(value);
                }}
              />
            </FieldRoot>
          </div>
          <FieldRoot name="coverage-radius">
            <FieldLabel id="gedtm30-radius-label">Radius: {radiusMeters.toLocaleString()} m</FieldLabel>
            <Slider
              aria-labelledby="gedtm30-radius-label"
              min={500}
              max={5000}
              step={100}
              value={[radiusMeters]}
              onValueChange={(value) => {
                invalidate();
                setRadiusMeters(Number(Array.isArray(value) ? value[0] : value));
              }}
            >
              <SliderControl>
                <SliderTrack>
                  <SliderIndicator />
                  <SliderThumb />
                </SliderTrack>
              </SliderControl>
            </Slider>
            <FieldDescription>500–5,000 m radius. Terrain grid: up to 512 × 512 samples.</FieldDescription>
          </FieldRoot>
          <div className="flex items-center gap-2">
            <Button type="button" onClick={() => void prepare()} disabled={busy}>
              {busy ? "Preparing terrain…" : error ? "Retry terrain" : ready ? "Prepare again" : "Prepare terrain"}
            </Button>
            {busy ? (
              <Button type="button" variant="secondary" onClick={invalidate}>
                Cancel
              </Button>
            ) : null}
            {ready ? (
              <span role="status" className="text-xs text-success">
                Terrain saved on this device
              </span>
            ) : null}
          </div>
          <FieldRoot name="terrain-preparation">
            {error ? (
              <FieldError match={true} role="alert">
                {error}
              </FieldError>
            ) : null}
          </FieldRoot>
        </>
      ) : null}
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
    </section>
  );
}
