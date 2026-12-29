import type * as React from "react";
import { useEffect, useId, useRef, useState } from "react";
import { MapPinIcon, MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { BASEMAPS } from "@/shared/basemaps";
import type { MissionBasemapStyle } from "@/shared/map-tiles";
import {
  WorldOriginMapOverlays,
  type WorldOriginMapFootprint,
  type WorldOriginMapSelection,
} from "./world-origin-map-overlays";
import { WorldOriginSearchControls } from "./world-origin-search-controls";
import { useWorldOriginSearch } from "./use-world-origin-search";
import {
  buildVisibleOsmTiles,
  latToWorldY,
  lonToWorldX,
  roundGeoCoord,
  worldXToLon,
  worldYToLat,
} from "./world-origin-map-math";

const MIN_ZOOM = 2;
const MAX_ZOOM = 18;
const DEFAULT_CENTER = { lat: 10.762622, lon: 106.660172 };
const PAN_DIRECTIONS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -24, y: 0 },
  ArrowRight: { x: 24, y: 0 },
  ArrowUp: { x: 0, y: -24 },
  ArrowDown: { x: 0, y: 24 },
};
type MapDrag = { pointerId: number; startX: number; startY: number; lastX: number; lastY: number; moved: boolean };

export interface WorldOriginMapViewport {
  center: { lat: number; lon: number };
  zoom: number;
}

export function WorldOriginMapPicker({
  lat,
  lon,
  originSelected,
  coverageRadiusM,
  footprints = [],
  onAnnounce = () => {},
  appliedGeo,
  basemapStyle = "openstreetmap",
  viewportRestore,
  onViewportChange,
  embeddedSplit = false,
  onSelect,
  onApply,
}: {
  lat: number;
  lon: number;
  /** Explicitly distinguishes no location from a selected origin at (0, 0). */
  originSelected?: boolean;
  coverageRadiusM?: number;
  /** Map-scene and terrain extents to draw on this map. */
  footprints?: readonly WorldOriginMapFootprint[];
  onAnnounce?: (message: string) => void;
  appliedGeo?: { lat: number; lon: number } | null;
  basemapStyle?: MissionBasemapStyle;
  /** One-shot camera restore used when returning from Wizard import mode. */
  viewportRestore?: { revision: number; viewport: WorldOriginMapViewport };
  /** Reports camera-only changes; this never changes the selected origin. */
  onViewportChange?: (viewport: WorldOriginMapViewport) => void;
  /** Uses borderless flex-fill framing for the World 2D 55/45 split layout. */
  embeddedSplit?: boolean;
  onSelect: (nextLat: number, nextLon: number, selection?: WorldOriginMapSelection) => void;
  onApply?: (geo: { lat: number; lon: number } | null) => void;
}) {
  const hasOrigin = originSelected ?? (!!coverageRadiusM || Math.abs(lat) > 1e-6 || Math.abs(lon) > 1e-6);
  // Local Web Mercator scale at the marker, in metres per pixel at zoom zero.
  const scale = (2 * Math.PI * 6378137 * Math.cos((lat * Math.PI) / 180)) / 256;
  const hasCoverageRadius =
    hasOrigin && Number.isFinite(coverageRadiusM) && Boolean(coverageRadiusM && coverageRadiusM > 0);
  const fitZoom =
    hasCoverageRadius && coverageRadiusM
      ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.floor(Math.log2((scale * 88) / coverageRadiusM))))
      : null;
  const [center, setCenter] = useState(() => (hasOrigin ? { lat, lon } : DEFAULT_CENTER));
  const [zoom, setZoom] = useState(() => fitZoom ?? (hasOrigin ? 16 : 13));
  const [mapSize, setMapSize] = useState({ width: 320, height: 220 });
  const [tileLoadError, setTileLoadError] = useState(false);
  const tileFailureAnnouncedRef = useRef(false);
  const mapRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<{ lat: number; lon: number } | null>(null);
  const previousOriginSelectedRef = useRef<boolean | undefined>(originSelected);
  const previousOriginRef = useRef<{ lat: number; lon: number }>({ lat, lon });
  const previousCoverageRadiusRef = useRef<number | undefined>(hasCoverageRadius ? coverageRadiusM : undefined);
  const dragRef = useRef<MapDrag | null>(null);
  const previousViewportRevisionRef = useRef<number | null>(null);
  const viewportChangeRef = useRef(onViewportChange);
  viewportChangeRef.current = onViewportChange;
  const mapInstructionsId = useId();
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const sync = () => setMapSize({ width: el.clientWidth || 320, height: el.clientHeight || 220 });
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setZoom((prev) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + (event.deltaY < 0 ? 1 : -1))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => (observer.disconnect(), el.removeEventListener("wheel", onWheel));
  }, []);
  const search = useWorldOriginSearch({
    center,
    onPickResult: (result) => {
      const lat6 = roundGeoCoord(result.lat);
      const lon6 = roundGeoCoord(result.lon);
      lastEmittedRef.current = { lat: lat6, lon: lon6 };
      setCenter({ lat: lat6, lon: lon6 });
      setZoom((prev) => fitZoom ?? result.zoom ?? Math.max(prev, 17));
      onSelect(lat6, lon6, { displayName: result.displayName, attribution: result.attribution });
    },
  });
  const { status, setStatus, clearSearch } = search;
  useEffect(() => {
    if (!viewportRestore || previousViewportRevisionRef.current === viewportRestore.revision) return;
    previousViewportRevisionRef.current = viewportRestore.revision;
    setCenter(viewportRestore.viewport.center);
    setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, viewportRestore.viewport.zoom)));
  }, [viewportRestore]);
  useEffect(() => {
    viewportChangeRef.current?.({ center, zoom });
  }, [center, zoom]);
  useEffect(() => {
    const emitted = lastEmittedRef.current;
    const fromSelf = emitted && Math.abs(emitted.lat - lat) < 1e-6 && Math.abs(emitted.lon - lon) < 1e-6;
    const nextRadius = hasCoverageRadius ? coverageRadiusM : undefined;
    const radiusChanged = nextRadius !== previousCoverageRadiusRef.current;
    previousCoverageRadiusRef.current = nextRadius;
    const prevOrigin = previousOriginRef.current;
    const coordsChanged = Math.abs(prevOrigin.lat - lat) >= 1e-6 || Math.abs(prevOrigin.lon - lon) >= 1e-6;
    previousOriginRef.current = { lat, lon };
    const shouldFitRadius = radiusChanged && nextRadius !== undefined && fitZoom !== null;
    const wasSelected = previousOriginSelectedRef.current;
    previousOriginSelectedRef.current = originSelected;
    if (originSelected === false) {
      if (wasSelected) {
        setCenter(DEFAULT_CENTER);
        setZoom(13);
        clearSearch();
        setStatus("");
      }
      lastEmittedRef.current = null;
      return;
    }
    if (originSelected === undefined && !coverageRadiusM && Math.abs(lat) <= 1e-6 && Math.abs(lon) <= 1e-6) return;
    const becameSelected = originSelected === true && wasSelected === false;
    if (fromSelf) {
      lastEmittedRef.current = null;
      if (shouldFitRadius) setZoom(fitZoom);
      return;
    }
    if (!becameSelected && !coordsChanged && !shouldFitRadius) return;
    setCenter({ lat, lon });
    setZoom((prev) => fitZoom ?? (prev < 15 ? 16 : prev));
    if (becameSelected || coordsChanged) {
      clearSearch();
      setStatus("");
    }
  }, [lat, lon, originSelected, coverageRadiusM, hasCoverageRadius, fitZoom]);
  const effectiveMaxZoom = BASEMAPS[basemapStyle].maxNativeZoom ?? MAX_ZOOM;
  const clampedZoom = Math.min(zoom, effectiveMaxZoom);
  const { tiles, centerWx, centerWy, halfW, halfH } = buildVisibleOsmTiles(
    center,
    clampedZoom,
    mapSize.width,
    mapSize.height,
    basemapStyle,
  );
  const tileSetKey = tiles.map((tile) => tile.key).join("|");
  useEffect(() => {
    setTileLoadError(false);
    tileFailureAnnouncedRef.current = false;
  }, [tileSetKey]);
  const pinLeft = hasOrigin ? lonToWorldX(lon, clampedZoom) - centerWx + halfW : halfW;
  const pinTop = hasOrigin ? latToWorldY(lat, clampedZoom) - centerWy + halfH : halfH;
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: false,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 4) {
      drag.moved = true;
    }
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    if (!drag.moved) return;
    setCenter((prev) => ({
      lat: worldYToLat(latToWorldY(prev.lat, clampedZoom) - dy, clampedZoom),
      lon: worldXToLon(lonToWorldX(prev.lon, clampedZoom) - dx, clampedZoom),
    }));
  };
  const selectMapOrigin = (nextLat: number, nextLon: number) => {
    const lat6 = roundGeoCoord(nextLat);
    const lon6 = roundGeoCoord(nextLon);
    lastEmittedRef.current = { lat: lat6, lon: lon6 };
    clearSearch();
    onSelect(lat6, lon6, { displayName: `${lat6.toFixed(6)}, ${lon6.toFixed(6)}` });
    setStatus("Origin updated from 2D map.");
  };
  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      /* ignore */
    }
    if (drag.moved) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const clickWx = centerWx + (event.clientX - rect.left - halfW);
    const clickWy = centerWy + (event.clientY - rect.top - halfH);
    const nextLat = roundGeoCoord(worldYToLat(clickWy, clampedZoom));
    const nextLon = roundGeoCoord(worldXToLon(clickWx, clampedZoom));
    selectMapOrigin(nextLat, nextLon);
  };
  const handleMapKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter") {
      event.preventDefault();
      selectMapOrigin(center.lat, center.lon);
      return;
    }
    const direction = PAN_DIRECTIONS[event.key];
    if (!direction) return;
    event.preventDefault();
    setCenter((prev) => ({
      lat: worldYToLat(latToWorldY(prev.lat, clampedZoom) + direction.y, clampedZoom),
      lon: worldXToLon(lonToWorldX(prev.lon, clampedZoom) + direction.x, clampedZoom),
    }));
  };
  const basemapMeta = BASEMAPS[basemapStyle];
  return (
    <div
      className={
        embeddedSplit ? "flex h-full min-h-0 flex-col gap-2" : "flex flex-col gap-2 border-t border-border p-4"
      }
      data-testid="world-origin-map-picker"
    >
      <WorldOriginSearchControls search={search} />
      <div
        ref={mapRef}
        role="application"
        aria-label="2D OpenStreetMap coordinate picker"
        aria-describedby={mapInstructionsId}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onKeyDown={handleMapKeyDown}
        className={`relative w-full cursor-crosshair select-none overflow-hidden rounded-(--radius) border border-border bg-muted touch-none ${
          embeddedSplit ? "min-h-[220px] flex-1 lg:min-h-0" : "h-52"
        }`}
        data-testid="world-origin-osm-canvas"
      >
        {tiles.map((tile) => (
          <img
            key={tile.key}
            src={tile.url}
            alt=""
            draggable={false}
            className="pointer-events-none absolute size-64 max-w-none select-none"
            style={{ left: `${tile.left}px`, top: `${tile.top}px` }}
            onError={() => {
              setTileLoadError(true);
              if (tileFailureAnnouncedRef.current) return;
              tileFailureAnnouncedRef.current = true;
              onAnnounce("Map tiles failed to load. Enter coordinates or pan/zoom to retry.");
            }}
          />
        ))}
        <WorldOriginMapOverlays
          footprints={footprints}
          originSelected={hasOrigin}
          originLat={lat}
          originLon={lon}
          coverageRadiusM={coverageRadiusM}
          zoom={clampedZoom}
          centerWorldX={centerWx}
          centerWorldY={centerWy}
          halfWidth={halfW}
          halfHeight={halfH}
        />
        {hasOrigin ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full text-primary drop-shadow"
            style={{ left: `${pinLeft}px`, top: `${pinTop}px` }}
            data-testid="world-origin-map-pin"
          >
            <MapPinIcon weight="fill" className="size-7" />
          </div>
        ) : null}
        <div
          className="absolute right-2 top-2 z-20 flex flex-col gap-1 rounded-(--radius) border border-border bg-background/75 p-1 shadow-sm backdrop-blur-sm dark:bg-background/70"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom in map"
            onClick={() => setZoom((z) => Math.min(effectiveMaxZoom, z + 1))}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom out map"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
          >
            <MinusIcon aria-hidden="true" />
          </Button>
        </div>
        <a
          href={basemapMeta.creditHref}
          target="_blank"
          rel="noreferrer"
          onPointerDown={(event) => event.stopPropagation()}
          className="absolute bottom-1 left-1.5 z-20 rounded-(--radius) border border-border bg-background/75 px-1.5 py-0.5 text-xs text-muted-foreground backdrop-blur-sm hover:text-foreground dark:bg-background/70"
        >
          {basemapMeta.creditLabel}
        </a>
      </div>
      <div className="flex flex-col justify-between gap-2">
        <p className={`m-0 min-w-0 flex-1 text-xs ${tileLoadError ? "text-warning" : "text-muted-foreground"}`}>
          {tileLoadError
            ? "Map tiles failed to load. Enter coordinates below or pan/zoom to retry."
            : status ||
              "Drag or use arrow keys to pan · Scroll to zoom · Click map or press Enter to select its center."}
        </p>
        {onApply ? (
          <div className="flex shrink-0 items-center gap-2 min-w-0 w-full">
            {appliedGeo ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-w-0 flex-1"
                onClick={() => {
                  onApply(null);
                  setStatus("2D map cleared.");
                }}
                data-testid="world-origin-clear-map"
              >
                Clear
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              className="min-w-0 flex-1"
              disabled={!hasOrigin}
              onClick={() => {
                onApply({ lat, lon });
                setStatus("2D map applied beneath the 3D World.");
              }}
              data-testid="world-origin-apply-map"
            >
              {appliedGeo && Math.abs(appliedGeo.lat - lat) < 1e-6 && Math.abs(appliedGeo.lon - lon) < 1e-6
                ? "Applied"
                : "Apply"}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
