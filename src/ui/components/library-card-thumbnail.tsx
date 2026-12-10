import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import {
  normalizeLibraryThumbnailArtwork,
  type LibraryThumbnailArtworkKind,
} from "./library-thumbnail-artwork";
import {
  DEV_SCENARIO_IDS,
  useDevScenarioEnabled,
} from "@/shared/dev-scenario-state";

export type LibraryCardThumbnailArtworkKind = Exclude<
  LibraryThumbnailArtworkKind,
  | "ai-model-empty-state"
  | "projects-folder"
  | "starred-folder"
  | "world-empty-state"
>;

const CARD_ARTWORK_OCCUPANCY: Record<LibraryCardThumbnailArtworkKind, number> =
  {
    "ai-model-card": 0.7,
    drone: 0.85,
    robot: 0.85,
    folder: 0.5,
    mission: 0.8,
    world: 0.65,
  };

const CARD_ARTWORK = Object.fromEntries(
  Object.entries(CARD_ARTWORK_OCCUPANCY).map(([kind, occupancy]) => [
    kind,
    normalizeLibraryThumbnailArtwork(
      kind as LibraryCardThumbnailArtworkKind,
      occupancy,
    ),
  ]),
) as Record<LibraryCardThumbnailArtworkKind, string>;

const BASE_CLASSES =
  "ms-lib-thumb relative flex items-center justify-center aspect-4/3 overflow-hidden text-muted-foreground bg-muted border-b border-b-border";

type LibraryCardThumbnailProps<T extends ElementType> = {
  as?: T;
  className?: string;
  children?: ReactNode;
  fallbackArtworkKind?: LibraryCardThumbnailArtworkKind;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "children" | "className">;

export function LibraryCardThumbnailArtwork({
  kind,
  className,
}: {
  kind: LibraryCardThumbnailArtworkKind;
  className?: string;
}) {
  return (
    <span
      className={`block aspect-video w-full ${
        kind === "world" ? "text-muted-foreground" : ""
      } ${className ?? ""}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: CARD_ARTWORK[kind] }}
    />
  );
}

export function LibraryCardThumbnail<T extends ElementType = "span">({
  as,
  className: variantClassName,
  children,
  fallbackArtworkKind = "mission",
  ...props
}: LibraryCardThumbnailProps<T>) {
  const showDefaultThumbnail = useDevScenarioEnabled(
    DEV_SCENARIO_IDS.libraryDefaultThumbnail,
  );
  const Component = as ?? "span";
  const className = [
    BASE_CLASSES,
    variantClassName,
    as === "button"
      ? "p-0 [border:0] appearance-none cursor-pointer"
      : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Component {...props} className={className}>
      {showDefaultThumbnail ? (
        <span data-testid="ms-lib-default-thumbnail">
          <LibraryCardThumbnailArtwork
            kind={fallbackArtworkKind}
            className="h-full aspect-auto"
          />
        </span>
      ) : (
        children
      )}
    </Component>
  );
}
