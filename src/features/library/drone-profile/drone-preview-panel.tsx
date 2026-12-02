import { ArrowCounterClockwiseIcon, InfoIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { Card, CardContent } from "skytrack-ui/card";
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarSeparator,
} from "skytrack-ui/toolbar";
import type { DroneGeometry } from "@/domain/drone-geometry";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";
import { DronePreview } from "./preview/drone-preview";
import { DroneGlbPreview } from "./preview/drone-glb-preview";
import type { DroneAppearanceMode } from "@/features/library/database/drone-store";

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
}) {
  const showGlbPreview =
    appearanceMode === "imported-glb" && Boolean(glbSourceBytes);
  return (
    <aside
      className="order-first min-w-0 min-h-0 h-full xl:order-0 xl:col-start-2 xl:row-start-1 xl:sticky xl:top-30 xl:h-[calc(100vh-10.625rem)] xl:self-start"
      aria-label="Live drone preview"
    >
      <Card
        as="section"
        className="h-full min-h-0 overflow-hidden p-0 border-border border-r-0! border-t-0! border-b-0! border-l"
      >
        <CardContent className="flex h-full min-h-0 flex-col gap-4 p-0">
          <div className="relative aspect-4/3 min-h-72 flex-1 overflow-hidden xl:aspect-auto xl:min-h-0 xl:max-h-[640px] p-6">
            {showGlbPreview && glbSourceBytes ? (
              <DroneGlbPreview
                sourceBytes={glbSourceBytes}
                rotationDegrees={glbRotationDegrees}
                viewMode={view}
                resetKey={resetKey}
              />
            ) : (
              <DronePreview
                profile={geometry}
                sensors={sensors}
                viewMode={view}
                resetKey={resetKey}
              />
            )}
            {!geometryValid && (
              <div
                className="absolute bottom-14 right-4 rounded-(--radius) border border-warning bg-background/90 px-2 py-1 text-sm text-warning"
                role="status"
              >
                Preview shows last valid geometry
              </div>
            )}
            <Toolbar
              aria-label="Drone preview controls"
              className="absolute top-8 right-8"
            >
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
                    {preset === "isometric"
                      ? "Isometric"
                      : preset === "top"
                        ? "Top"
                        : "Front"}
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
          {!showGlbPreview && (
            <Alert variant="default" role="note" className="mx-6 w-auto">
              <InfoIcon className="size-5 shrink-0" aria-hidden="true" />
              <AlertDescription>
                This is a generic 3D mock-up for conceptual visualization.
                Shapes are illustrative and do not represent an actual drone.
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-col gap-4 px-6 pb-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatTile label="Total mass" value={`${massKg.toFixed(2)} kg`} />
              <StatTile
                label="Payload mass"
                value={`${payloadMassKg.toFixed(2)} kg`}
              />
              <StatTile
                label="Thrust / weight"
                value={`${thrustRatio.toFixed(2)}×`}
              />
              <StatTile
                label="Thrust reserve"
                value={`${Math.max(
                  0,
                  Math.min(100, (1 - 1 / thrustRatio) * 100),
                ).toFixed(0)}%`}
              />
            </div>
          </div>
        </CardContent>
      </Card>
    </aside>
  );
}
