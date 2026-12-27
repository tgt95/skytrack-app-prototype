import { ArrowCounterClockwiseIcon, InfoIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator } from "skytrack-ui/toolbar";
import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import type { DroneGeometry } from "@/domain/drone-geometry";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";
import { DronePreview } from "@/features/library/drone-profile/preview/drone-preview";
import { DroneGlbPreview } from "@/features/library/drone-profile/preview/drone-glb-preview";
import type { DroneAppearanceMode } from "@/features/library/database/drone-store";

const stageToggleClassName = [
  "group relative inline-flex items-center gap-2 h-auto py-2.5 px-3.5 rounded-none bg-transparent text-muted-foreground text-sm font-semibold whitespace-nowrap",
  "hover:bg-transparent hover:text-foreground disabled:opacity-[0.55] aria-disabled:opacity-[0.55] aria-disabled:cursor-not-allowed",
  "data-[active]:bg-transparent data-[active]:text-primary data-[active]:hover:text-primary aria-pressed:bg-transparent aria-pressed:text-primary",
  '[&[data-pressed="true"]::after]:[content:""] [&[data-pressed="true"]::after]:absolute [&[data-pressed="true"]::after]:left-2.5 [&[data-pressed="true"]::after]:right-2.5 [&[data-pressed="true"]::after]:-bottom-0.25 [&[data-pressed="true"]::after]:h-0.5 [&[data-pressed="true"]::after]:rounded-(--radius) [&[data-pressed="true"]::after]:bg-(--primary)',
  '[&[aria-pressed="true"]::after]:[content:""] [&[aria-pressed="true"]::after]:absolute [&[aria-pressed="true"]::after]:left-2.5 [&[aria-pressed="true"]::after]:right-2.5 [&[aria-pressed="true"]::after]:-bottom-0.25 [&[aria-pressed="true"]::after]:h-0.5 [&[aria-pressed="true"]::after]:rounded-(--radius) [&[aria-pressed="true"]::after]:bg-(--primary)',
  '[&[data-active]::after]:[content:""] [&[data-active]::after]:absolute [&[data-active]::after]:left-2.5 [&[data-active]::after]:right-2.5 [&[data-active]::after]:-bottom-0.25 [&[data-active]::after]:h-0.5 [&[data-active]::after]:rounded-(--radius) [&[data-active]::after]:bg-(--primary)',
  "[@media_(max-width:_61.25rem)]:py-2 [@media_(max-width:_61.25rem)]:px-2.5 [@media_(max-width:_61.25rem)]:text-sm",
].join(" ");

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col not-last:border-r not-last:border-border px-3 first:pl-0 last:pr-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="h4 tabular-nums">{value}</div>
    </div>
  );
}

export function DronePreviewPanel({
  geometry,
  sensors,
  geometryValid,
  massKg,
  payloadMassKg,
  thrustRatio,
  view,
  setView,
  resetKey,
  setResetKey,
  appearanceMode,
  glbSourceBytes,
  glbRotationDegrees,
  tab = "geometry",
  onTabChange,
}: {
  geometry: DroneGeometry;
  sensors: readonly DroneSensorProfile[];
  geometryValid: boolean;
  massKg: number;
  payloadMassKg: number;
  thrustRatio: number;
  view: "isometric" | "top" | "front";
  setView: (view: "isometric" | "top" | "front") => void;
  resetKey: number;
  setResetKey: (update: (key: number) => number) => void;
  appearanceMode: DroneAppearanceMode;
  glbSourceBytes: Uint8Array | null;
  glbRotationDegrees: number;
  tab?: string;
  onTabChange?: (nextTab: "geometry" | "payloads" | "appearance") => void;
}) {
  const showGlbPreview = appearanceMode === "imported-glb" && Boolean(glbSourceBytes);
  return (
    <section
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas"
      aria-label="Live drone preview"
    >
      <div
        className="ms-stage-minibar flex-[0_0_auto] flex items-stretch bg-card border-b border-b-border py-0 pl-0 pr-4"
        data-testid="ms-stage-minibar"
      >
        <ToggleGroup
          className="flex items-stretch gap-0 p-0 [border:0] rounded-none bg-transparent"
          value={[tab]}
          onValueChange={(next: string[]) => {
            const value = next[0];
            if (value === "geometry" || value === "payloads" || value === "appearance") onTabChange?.(value);
          }}
          aria-label="Drone profile sections"
        >
          <Toggle
            className={stageToggleClassName}
            value="geometry"
            aria-label="Geometry"
            data-active={tab === "geometry" ? "" : undefined}
          >
            Geometry
          </Toggle>
          <Toggle
            className={stageToggleClassName}
            value="payloads"
            aria-label="Payloads and sensors"
            data-active={tab === "payloads" ? "" : undefined}
          >
            Payloads &amp; sensors
          </Toggle>
          <Toggle
            className={stageToggleClassName}
            value="appearance"
            aria-label="Appearance"
            data-active={tab === "appearance" ? "" : undefined}
          >
            Appearance
          </Toggle>
        </ToggleGroup>
      </div>
      <div className="relative flex-1 min-h-0 overflow-hidden bg-canvas">
        <div className="relative h-full min-h-0 overflow-hidden bg-canvas">
          {showGlbPreview && glbSourceBytes ? (
            <DroneGlbPreview
              sourceBytes={glbSourceBytes}
              rotationDegrees={glbRotationDegrees}
              viewMode={view}
              resetKey={resetKey}
            />
          ) : (
            <DronePreview profile={geometry} sensors={sensors} viewMode={view} resetKey={resetKey} />
          )}
          {!geometryValid && (
            <div
              className="absolute bottom-14 right-4 rounded-(--radius) border border-warning bg-background/90 px-2 py-1 text-sm text-warning"
              role="status"
            >
              Preview shows last valid geometry
            </div>
          )}
          <Toolbar aria-label="Drone preview controls" className="absolute top-4 right-4">
            <ToolbarGroup aria-label="Preview view">
              {(["isometric", "top", "front"] as const).map((preset) => (
                <ToolbarButton
                  key={preset}
                  type="button"
                  onClick={() => {
                    setView(preset);
                    setResetKey((key) => key + 1);
                  }}
                >
                  {preset === "isometric" ? "Isometric" : preset === "top" ? "Top" : "Front"}
                </ToolbarButton>
              ))}
            </ToolbarGroup>
            <ToolbarSeparator />
            <ToolbarGroup>
              <ToolbarButton
                type="button"
                size="icon"
                aria-label="Reset view"
                title="Reset view"
                onClick={() => {
                  setView("isometric");
                  setResetKey((key) => key + 1);
                }}
              >
                <ArrowCounterClockwiseIcon aria-hidden="true" />
              </ToolbarButton>
            </ToolbarGroup>
          </Toolbar>
        </div>
      </div>
      <div className="shrink-0 border-t border-border bg-card">
        {!showGlbPreview && (
          <Alert variant="default" role="note" className="mx-6 mt-4 w-auto">
            <InfoIcon className="size-5 shrink-0" aria-hidden="true" />
            <AlertDescription>
              This is a generic 3D mock-up for conceptual visualization. Shapes are illustrative and do not represent an
              actual drone.
            </AlertDescription>
          </Alert>
        )}
        <div className="flex flex-col gap-4 px-6 py-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label="Total mass" value={`${massKg.toFixed(2)} kg`} />
            <StatTile label="Payload mass" value={`${payloadMassKg.toFixed(2)} kg`} />
            <StatTile label="Thrust / weight" value={`${thrustRatio.toFixed(2)}×`} />
            <StatTile
              label="Thrust reserve"
              value={`${Math.max(0, Math.min(100, (1 - 1 / thrustRatio) * 100)).toFixed(0)}%`}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
