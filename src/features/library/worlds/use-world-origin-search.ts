import { useEffect, useRef, useState } from "react";
import type { GeoAttribution } from "@/domain/mission-types";
import { searchGeocoder, suggestGeocoder, type GeocodeResult } from "@/shared/geocoder";
import { parseWorldOriginQuery } from "./world-origin-map-math";

export type WorldOriginPickResult = GeocodeResult & { zoom?: number; attribution?: GeoAttribution };

const SHORT_LINK_NOTICE =
  "Short Google Maps links can't be resolved offline. Paste the full google.com/maps URL or lat, lon coordinates.";

export function useWorldOriginSearch({
  center,
  onPickResult,
}: {
  center: { lat: number; lon: number };
  onPickResult: (result: WorldOriginPickResult) => void;
}) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<WorldOriginPickResult[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [status, setStatus] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const selectedTextRef = useRef<string | null>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const onPickRef = useRef(onPickResult);
  onPickRef.current = onPickResult;

  const nearLat = center.lat;
  const nearLon = center.lon;

  const tryResolveLocalQuery = (raw: string): boolean => {
    const parsed = parseWorldOriginQuery(raw);
    if (!parsed) return false;
    suggestAbortRef.current?.abort();
    if (parsed.kind === "short-google-link") {
      setSuggestions([]);
      setSuggestionsOpen(false);
      setStatus(SHORT_LINK_NOTICE);
      return true;
    }
    const formatted = `${parsed.lat.toFixed(6)}, ${parsed.lon.toFixed(6)}`;
    selectedTextRef.current = formatted;
    setQuery(formatted);
    setSuggestions([]);
    setSuggestionsOpen(false);
    setStatus(
      parsed.source === "google-maps"
        ? `Converted Google Maps link · ${formatted}`
        : parsed.source === "osm"
          ? `Located from OpenStreetMap link · ${formatted}`
          : `Located ${formatted}`,
    );
    onPickRef.current({ lat: parsed.lat, lon: parsed.lon, displayName: formatted, zoom: parsed.zoom });
    return true;
  };

  useEffect(() => {
    suggestAbortRef.current?.abort();
    const trimmed = query.trim();
    if (trimmed.length < 3 || selectedTextRef.current === trimmed) {
      setSuggestions([]);
      setSuggestionsOpen(false);
      return;
    }
    selectedTextRef.current = null;

    const parsed = parseWorldOriginQuery(trimmed);
    if (parsed?.kind === "short-google-link") {
      setSuggestions([]);
      setSuggestionsOpen(false);
      setStatus(SHORT_LINK_NOTICE);
      return;
    }
    if (parsed?.kind === "coords") {
      const formatted = `${parsed.lat.toFixed(6)}, ${parsed.lon.toFixed(6)}`;
      const label =
        parsed.source === "google-maps"
          ? `Use Google Maps coordinates: ${formatted}`
          : parsed.source === "osm"
            ? `Use OpenStreetMap coordinates: ${formatted}`
            : `Jump to ${formatted}`;
      setSuggestions([{ lat: parsed.lat, lon: parsed.lon, displayName: label, zoom: parsed.zoom }]);
      setSuggestionsOpen(true);
      setActiveIndex(0);
      return;
    }

    const controller = new AbortController();
    suggestAbortRef.current = controller;
    const timer = window.setTimeout(() => {
      void suggestGeocoder(trimmed, { signal: controller.signal, near: { lat: nearLat, lon: nearLon } })
        .then(({ results }) => {
          if (controller.signal.aborted) return;
          setSuggestions(results);
          setSuggestionsOpen(true);
          setActiveIndex(-1);
        })
        .catch(() => {
          if (!controller.signal.aborted) setSuggestionsOpen(false);
        });
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, nearLat, nearLon]);

  useEffect(() => () => searchAbortRef.current?.abort(), []);

  const clearSearch = () => {
    selectedTextRef.current = null;
    setQuery("");
    setSuggestions([]);
    setSuggestionsOpen(false);
  };

  const applyResult = (result: WorldOriginPickResult) => {
    const parsed = parseWorldOriginQuery(query);
    if (parsed?.kind === "coords") {
      tryResolveLocalQuery(query);
      return;
    }
    selectedTextRef.current = result.displayName;
    setQuery(result.displayName);
    setSuggestions([]);
    setSuggestionsOpen(false);
    setStatus(`Selected: ${result.displayName.split(",").slice(0, 2).join(",")}`);
    onPickRef.current(result);
  };

  const resolvePaste = (text: string): boolean => tryResolveLocalQuery(text);

  const runSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed || searching) return;
    if (tryResolveLocalQuery(trimmed)) return;
    suggestAbortRef.current?.abort();
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearching(true);
    setStatus("Searching address…");
    setSuggestionsOpen(false);
    try {
      const { results, attribution } = await searchGeocoder(trimmed, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!results[0]) {
        setStatus("No matching address found.");
        return;
      }
      applyResult({ ...results[0], attribution });
    } catch (error) {
      if (controller.signal.aborted) return;
      setStatus(error instanceof Error ? error.message : "Address search unavailable.");
    } finally {
      if (searchAbortRef.current === controller) setSearching(false);
    }
  };

  return {
    query,
    setQuery,
    suggestions,
    setSuggestions,
    suggestionsOpen,
    setSuggestionsOpen,
    searching,
    status,
    setStatus,
    activeIndex,
    setActiveIndex,
    applyResult,
    clearSearch,
    resolvePaste,
    runSearch,
  };
}
