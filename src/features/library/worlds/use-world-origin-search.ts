import { useEffect, useRef, useState } from "react";
import { searchGeocoder, suggestGeocoder, type GeocodeResult } from "@/shared/geocoder";

export function useWorldOriginSearch({
  center,
  onPickResult,
}: {
  center: { lat: number; lon: number };
  onPickResult: (result: GeocodeResult) => void;
}) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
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

  useEffect(() => {
    suggestAbortRef.current?.abort();
    const trimmed = query.trim();
    if (trimmed.length < 3 || selectedTextRef.current === trimmed) {
      setSuggestions([]);
      setSuggestionsOpen(false);
      return;
    }
    selectedTextRef.current = null;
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

  const applyResult = (result: GeocodeResult) => {
    selectedTextRef.current = result.displayName;
    setQuery(result.displayName);
    setSuggestions([]);
    setSuggestionsOpen(false);
    setStatus(`Allocated: ${result.displayName.split(",").slice(0, 2).join(",")}`);
    onPickRef.current(result);
  };

  const runSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed || searching) return;
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearching(true);
    setStatus("Searching address…");
    setSuggestionsOpen(false);
    try {
      const { results } = await searchGeocoder(trimmed, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!results[0]) {
        setStatus("No matching address found.");
        return;
      }
      applyResult(results[0]);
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
    runSearch,
  };
}
