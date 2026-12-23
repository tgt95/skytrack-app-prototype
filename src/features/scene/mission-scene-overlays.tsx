import { CompassDial } from "@/ui/components/compass-dial";
import type { MutableRefObject, ReactNode } from "react";
import { AirplaneTakeoffIcon } from "@phosphor-icons/react";
import { ArrowFatDownAreaIcon } from "@/ui/components/custom-icons";
import type { MissionCubeSnap } from "./mission-compass-model";
import type { MissionBasemapStyle } from "./basemaps";
import type { MissionSceneProps } from "./mission-scene-types";
import { MissionCompassCube } from "./mission-compass-cube";
import { MissionSceneStatus } from "./mission-scene-status";
import { MissionSceneWorldModelStatus } from "./mission-scene-world-model-status";
import { BASEMAPS } from "./basemaps";

type Status = "loading" | "ready" | "error";
type Basemap = MissionBasemapStyle;

interface MissionSceneOverlaysProps {
  status: Status;
  basemapTilesLoading: boolean;
  homeCursorRef: MutableRefObject<HTMLDivElement | null>;
  tool: string;
  scaleIndicator: ReactNode;
  worldType: MissionSceneProps["mission"]["worldType"];
  world: MissionSceneProps["mission"]["world"];
  worldModelActive: boolean;
  basemap: Basemap;
  orientation: { heading: number; pitch: number };
  showCompassDial: boolean;
  onCubeSnap: (snap: MissionCubeSnap) => void;
  onCubeOrbitBy: (dx: number, dy: number) => void;
  onCubeOrbitEnd: () => void;
  without3d: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  onContinueWithout3D: () => void;
  worldModelLoading: boolean;
  worldModelError: string | null;
}

/** Presentational chrome around the Cesium host. */
export function MissionSceneOverlays({
  status,
  basemapTilesLoading,
  homeCursorRef,
  tool,
  scaleIndicator,
  worldType,
  world,
  worldModelActive,
  basemap,
  orientation,
  showCompassDial,
  onCubeSnap,
  onCubeOrbitBy,
  onCubeOrbitEnd,
  without3d,
  errorMessage,
  onRetry,
  onContinueWithout3D,
  worldModelLoading,
  worldModelError,
}: MissionSceneOverlaysProps) {
  return (
    <>
      {basemapTilesLoading && status === "ready" ? (
        <div
          className="pointer-events-none absolute left-1/2 bottom-1 z-30 -translate-x-1/2 rounded-(--radius) border border-border bg-card/95 px-3 py-1.5 text-xs text-muted-foreground shadow-md"
          role="status"
          aria-live="polite"
          data-testid="ms-basemap-loading"
        >
          Loading map imagery…
        </div>
      ) : null}
      {(tool === "home" || tool === "land") && status === "ready" ? (
        <div
          ref={homeCursorRef}
          aria-hidden="true"
          className="pointer-events-none absolute z-50 -translate-x-1/2 -translate-y-full"
          style={{ visibility: "hidden", pointerEvents: "none" }}
        >
          <div className="relative flex flex-col items-center">
            <div
              className={
                tool === "land"
                  ? "relative z-10 grid size-9 place-items-center rounded-full border-2 border-background bg-success text-white dark:text-background shadow-lg ring-2 ring-success/30"
                  : "relative z-10 grid size-9 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-lg ring-2 ring-primary/30"
              }
            >
              {tool === "land" ? (
                <ArrowFatDownAreaIcon size={18} weight="fill" aria-hidden="true" />
              ) : (
                <AirplaneTakeoffIcon size={18} weight="fill" />
              )}
            </div>
            <div
              className={
                tool === "land"
                  ? "-mt-1.5 size-3 rotate-45 rounded-br-sm border-r-2 border-b-2 border-background bg-success"
                  : "-mt-1.5 size-3 rotate-45 rounded-br-sm border-r-2 border-b-2 border-background bg-primary"
              }
            />
          </div>
        </div>
      ) : null}
      {status === "ready" ? scaleIndicator : null}
      {status === "ready" && (worldType === "2D" || (world !== "Blank space" && !worldModelActive)) ? (
        <a
          className="pointer-events-auto absolute left-0 bottom-0 z-20 rounded-tr-(--radius) bg-card/90 px-1 py-0.25 backdrop-blur-xs text-[10px] leading-tight text-muted-foreground [text-decoration:none] hover:text-foreground hover:[text-decoration:underline]"
          href={
            worldType === "2D" && (basemap === "openstreetmap" || basemap === "basic")
              ? BASEMAPS[basemap].osmCreditHref
              : BASEMAPS[basemap].creditHref
          }
          target="_blank"
          rel="noreferrer"
          aria-label={`${BASEMAPS[basemap].label} basemap attribution`}
          data-testid="ms-basemap-attribution"
        >
          {worldType === "2D" && (basemap === "openstreetmap" || basemap === "basic")
            ? BASEMAPS[basemap].osmCreditLabel
            : BASEMAPS[basemap].creditLabel}
        </a>
      ) : null}
      {status === "ready" && !without3d ? (
        <MissionCompassCube
          heading={orientation.heading}
          pitch={orientation.pitch}
          interactive
          onSnap={onCubeSnap}
          onOrbitBy={onCubeOrbitBy}
          onOrbitEnd={onCubeOrbitEnd}
        />
      ) : null}
      {showCompassDial && status === "ready" && !without3d ? (
        <CompassDial
          heading={orientation.heading}
          interactive
          testId="ms-compass-dial"
          className="absolute bottom-3 right-3 z-5 [.ms-scene-wrap.has-alt-ruler_&]:right-[calc(112px+0.75rem)]"
          onOrbitBy={onCubeOrbitBy}
          onOrbitEnd={onCubeOrbitEnd}
          onResetNorth={() => onCubeSnap({ heading: 0 })}
        />
      ) : null}
      <MissionSceneStatus
        status={status}
        without3d={without3d}
        errorMessage={errorMessage}
        onRetry={onRetry}
        onContinueWithout3D={onContinueWithout3D}
      />
      <MissionSceneWorldModelStatus
        active={worldModelActive && status === "ready"}
        loading={worldModelLoading}
        error={worldModelError}
      />
    </>
  );
}
