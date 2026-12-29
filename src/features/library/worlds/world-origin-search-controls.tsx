import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Input } from "skytrack-ui/input";
import type { useWorldOriginSearch } from "./use-world-origin-search";

export type WorldOriginSearchState = ReturnType<typeof useWorldOriginSearch>;

export function WorldOriginSearchControls({ search }: { search: WorldOriginSearchState }) {
  const {
    query,
    setQuery,
    suggestions,
    setSuggestions,
    suggestionsOpen,
    setSuggestionsOpen,
    activeIndex,
    setActiveIndex,
    applyResult,
    resolvePaste,
    runSearch,
    setStatus,
  } = search;

  return (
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
          if (pasted && resolvePaste(pasted)) event.preventDefault();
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
            if (suggestionsOpen && suggestions.length) {
              event.preventDefault();
              event.stopPropagation();
            }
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
  );
}
