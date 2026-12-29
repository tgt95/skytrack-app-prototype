import type * as React from "react";
import { useEffect, useRef, useState } from "react";
import { MagnifyingGlassIcon, MapPinIcon, MinusIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Input } from "skytrack-ui/input";
import { BASEMAPS } from "@/shared/basemaps";
import type { MissionBasemapStyle } from "@/shared/map-tiles";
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
type MapDrag = { pointerId: number; startX: number; startY: number; lastX: number; lastY: number; moved: boolean };
export function WorldOriginMapPicker({
  lat,
  lon,
  coverageRadiusM,
  onAnnounce = () => {},
  appliedGeo,
  basemapStyle = "openstreetmap",
  onSelect,
  onApply,
}: {
  lat: number;
  lon: number;
  coverageRadiusM?: number;
  onAnnounce?: (message: string) => void;
  appliedGeo?: { lat: number; lon: number } | null;
  basemapStyle?: MissionBasemapStyle;
  onSelect: (nextLat: number, nextLon: number) => void;
  onApply?: (geo: { lat: number; lon: number } | null) => void;
}) {
  const hasOrigin = !!coverageRadiusM || Math.abs(lat) > 1e-6 || Math.abs(lon) > 1e-6;
  // Local Web Mercator scale at the marker, in metres per pixel at zoom zero.
  const scale = (2 * Math.PI * 6378137 * Math.cos((lat * Math.PI) / 180)) / 256;
  const fitZoom = coverageRadiusM
    ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.floor(Math.log2((scale * 88) / coverageRadiusM))))
    : null;
  const [center, setCenter] = useState(() => (hasOrigin ? { lat, lon } : DEFAULT_CENTER));
  const [zoom, setZoom] = useState(() => fitZoom ?? (hasOrigin ? 16 : 13));
  const [mapSize, setMapSize] = useState({ width: 320, height: 220 });
  const [tileLoadError, setTileLoadError] = useState(false);
  const tileFailureAnnouncedRef = useRef(false);
  const mapRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<{ lat: number; lon: number } | null>(null);
  const dragRef = useRef<MapDrag | null>(null);
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const sync = () => setMapSize({ width: el.clientWidth || 320, height: el.clientHeight || 220 });
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const {
    query,
    setQuery,
    suggestions,
    setSuggestions,
    suggestionsOpen,
    setSuggestionsOpen,
    status,
    setStatus,
    activeIndex,
    setActiveIndex,
    applyResult,
    clearSearch,
    resolvePaste,
    runSearch,
  } = useWorldOriginSearch({
    center,
    onPickResult: (result) => {
      const lat6 = roundGeoCoord(result.lat);
      const lon6 = roundGeoCoord(result.lon);
      lastEmittedRef.current = { lat: lat6, lon: lon6 };
      setCenter({ lat: lat6, lon: lon6 });
      setZoom((prev) => fitZoom ?? result.zoom ?? Math.max(prev, 17));
      onSelect(lat6, lon6);
    },
  });
  useEffect(() => {
    if (!coverageRadiusM && Math.abs(lat) <= 1e-6 && Math.abs(lon) <= 1e-6) return;
    setCenter({ lat, lon });
    const emitted = lastEmittedRef.current;
    const fromSelf = emitted && Math.abs(emitted.lat - lat) < 1e-6 && Math.abs(emitted.lon - lon) < 1e-6;
    if (fromSelf) {
      lastEmittedRef.current = null;
      return;
    }
    setZoom((prev) => fitZoom ?? (prev < 15 ? 16 : prev));
    clearSearch();
    setStatus("");
  }, [lat, lon]);
  useEffect(() => {
    if (fitZoom !== null) setZoom(fitZoom);
  }, [fitZoom]);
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
  const diameter = coverageRadiusM ? (2 * coverageRadiusM * 2 ** clampedZoom) / scale : 0;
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
    lastEmittedRef.current = { lat: nextLat, lon: nextLon };
    clearSearch();
    onSelect(nextLat, nextLon);
    setStatus("Origin updated from 2D map.");
  };
  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    setZoom((prev) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + (event.deltaY < 0 ? 1 : -1))));
  };
  const basemapMeta = BASEMAPS[basemapStyle];
  const credit = { label: basemapMeta.creditLabel, href: basemapMeta.creditHref };
  return (
    <div className="flex flex-col gap-2 border-t border-border p-4" data-testid="world-origin-map-picker">
      <div className="relative">
        <Input
          type="text"
          size="sm"
          inputMode="search"
          aria-label="Search address, coordinates, or Google Maps URL"
          placeholder="Address, lat/lon, or Google Maps URL…"
          value={query}
          startAdornment={<MagnifyingGlassIcon aria-hidden="true" />}
          endAdornment={
            query ? (
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label="Clear address search"
                onClick={() => {
                  setQuery("");
                  setSuggestions([]);
                  setSuggestionsOpen(false);
                  setStatus("");
                }}
              >
                <XIcon aria-hidden="true" />
              </Button>
            ) : undefined
          }
          onPaste={(event) => {
            const pasted = event.clipboardData.getData("text");
            if (pasted && resolvePaste(pasted)) {
              event.preventDefault();
            }
          }}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setStatus("");
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && suggestions.length) {
              event.preventDefault();
              setSuggestionsOpen(true);
              setActiveIndex((index) => (index + 1) % suggestions.length);
            } else if (event.key === "ArrowUp" && suggestions.length) {
              event.preventDefault();
              setSuggestionsOpen(true);
              setActiveIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
            } else if (event.key === "Enter") {
              event.preventDefault();
              const picked = suggestions[activeIndex];
              if (suggestionsOpen && activeIndex >= 0 && picked) applyResult(picked);
              else void runSearch();
            } else if (event.key === "Escape") {
              setSuggestionsOpen(false);
            }
          }}
          data-testid="world-origin-search-input"
        />
        {suggestionsOpen && suggestions.length ? (
          <div
            role="listbox"
            className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 max-h-48 overflow-auto rounded-(--radius) border border-border bg-popover text-xs text-popover-foreground shadow-lg"
          >
            {suggestions.map((item, index) => (
              <button
                key={`${item.lat},${item.lon}`}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyResult(item)}
                className={[
                  "block w-full cursor-pointer border-0 px-2.5 py-1.5 text-left hover:bg-accent hover:text-accent-foreground",
                  index === activeIndex ? "bg-accent text-accent-foreground" : "bg-transparent",
                ].join(" ")}
              >
                {item.displayName}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div
        ref={mapRef}
        role="application"
        aria-label="2D OpenStreetMap coordinate picker"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className="relative h-52 w-full cursor-crosshair select-none overflow-hidden rounded-(--radius) border border-border bg-muted touch-none"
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
        {diameter > 0 && (
          <div
            data-testid="terrain-coverage-circle"
            aria-hidden="true"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-primary/15"
            style={{ left: pinLeft, top: pinTop, width: diameter, height: diameter }}
          />
        )}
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
          className="absolute right-2 top-2 z-20 flex flex-col gap-1"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom in map"
            onClick={() => setZoom((z) => Math.min(effectiveMaxZoom, z + 1))}
            style={{
              backgroundColor: "rgba(18, 20, 24, 0.9)",
              color: "#ffffff",
              borderColor: "rgba(255, 255, 255, 0.22)",
            }}
            className="border shadow-sm hover:opacity-90"
          >
            <PlusIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom out map"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
            style={{
              backgroundColor: "rgba(18, 20, 24, 0.9)",
              color: "#ffffff",
              borderColor: "rgba(255, 255, 255, 0.22)",
            }}
            className="border shadow-sm hover:opacity-90"
          >
            <MinusIcon aria-hidden="true" />
          </Button>
        </div>
        <a
          href={credit.href}
          target="_blank"
          rel="noreferrer"
          onPointerDown={(event) => event.stopPropagation()}
          className="absolute bottom-1 left-1.5 z-20 rounded-(--radius) bg-background/85 px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
        >
          {credit.label}
        </a>
      </div>
      <div className="flex flex-col justify-between gap-2">
        <p className={`m-0 min-w-0 flex-1 text-xs ${tileLoadError ? "text-warning" : "text-muted-foreground"}`}>
          {tileLoadError
            ? "Map tiles failed to load. Enter coordinates below or pan/zoom to retry."
            : status || "Drag to pan · Scroll to zoom · Click map or paste a Google Maps URL."}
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
