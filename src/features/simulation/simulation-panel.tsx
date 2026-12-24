import type { CameraViewSource } from "@/shared/camera-view-basis";
/* Simulation inspector: detail/event/console tabs, settings and run controls. */

import { useEffect, useState, type RefObject } from "react";
import {
  ArrowCounterClockwiseIcon,
  CaretDownIcon,
  CaretUpIcon,
  CheckCircleIcon,
  GearIcon,
  InfoIcon,
  PauseIcon,
  PlayIcon,
  QuestionIcon,
  StopIcon,
  WarningCircleIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import { Empty, EmptyDescription, EmptyTitle } from "skytrack-ui/empty";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import SimulationDetails from "./simulation-details";
import { SimulationSettingsForm } from "./simulation-settings-form";
import { InspectorField } from "@/features/design/controls/inspector-field";
import { WindEnvironmentSettingsSubpage } from "@/features/design/panels/wind-environment-settings-subpage";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { formatMeasurementText, useMeasurementSystem } from "@/shared/measurement-units";
import { windEnvironmentOf, type StudioMission, type WindEnvironmentSettings } from "@/domain/mission-model";
import type { WindVisualizationMode } from "@/features/simulation/wind-visualization";
import {
  type SimEventItem,
  type SimLogLine,
  type SimPlan,
  type SimDroneTelemetry,
  type SimSettings,
  type SimStatus,
} from "./simulation";

export interface SimulationPanelProps {
  sceneRef: RefObject<CameraViewSource | null>;
  mission: StudioMission;
  onUpdateMission: (next: StudioMission, label?: string) => void;
  onWindPreviewChange: (value: WindEnvironmentSettings | null) => void;
  windVisualization: WindVisualizationMode;
  onWindVisualizationChange: (mode: WindVisualizationMode) => void;
  plan: SimPlan | null;
  gateReason: string | null;
  telemetry: SimDroneTelemetry[];
  status: SimStatus;
  simT: number;
  totalT: number;
  runIndex: number;
  log: SimLogLine[];
  fired: SimEventItem[];
  settings: SimSettings;
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  onSettingsChange: (settings: SimSettings) => void;
  showConsole: boolean;
  tab: string;
  onTabChange: (tab: string) => void;
  onRun: () => void;
  onPause: () => void;
  onResume: () => void;
  onAbort: () => void;
  onRestart: () => void;
  onSelectEvent: (ev: SimEventItem) => void;
}

export { SimulationSettingsForm } from "./simulation-settings-form";
export type { SimulationSettingsFormProps } from "./simulation-settings-form";

/** Countdown (seconds) before the panel auto-restarts a completed/failed run. */
export const AUTO_RESTART_DELAY_S = 5;

export default function SimulationPanel(props: SimulationPanelProps) {
  const unitSystem = useMeasurementSystem();
  const {
    mission,
    onUpdateMission,
    onWindPreviewChange,
    windVisualization,
    onWindVisualizationChange,
    plan,
    gateReason,
    telemetry,
    status,
    simT,
    totalT,
    runIndex,
    log,
    fired,
    settings,
    settingsOpen,
    onSettingsOpenChange,
    onSettingsChange,
    showConsole,
    tab,
    onTabChange,
    onRun,
    onPause,
    onResume,
    onAbort,
    onRestart,
    onSelectEvent,
  } = props;
  const [autoRestartIn, setAutoRestartIn] = useState<number | null>(null);
  const [windSettingsOpen, setWindSettingsOpen] = useState(false);
  const activeTab = showConsole ? tab : tab === "console" ? "details" : tab;
  const windEnvironment = windEnvironmentOf(mission);
  const failedDroneNames = telemetry.filter((drone) => drone.status === "failed").map((drone) => drone.droneName);
  const hasDroneFailures = failedDroneNames.length > 0;

  // Source parity: completed/failed runs auto-restart after a short
  // countdown unless the operator cancels. The countdown text lives inside
  // the existing role=status/alert messages so assistive tech announces it.
  useEffect(() => {
    if (status === "completed" || status === "failed") {
      setAutoRestartIn(AUTO_RESTART_DELAY_S);
    } else {
      setAutoRestartIn(null);
    }
  }, [status]);

  useEffect(() => {
    if (autoRestartIn === null) return;
    if (autoRestartIn <= 0) {
      onRestart();
      return;
    }
    const id = window.setTimeout(() => {
      setAutoRestartIn((n) => (n === null ? n : n - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [autoRestartIn, onRestart]);

  const running = status === "running";
  const paused = status === "paused";
  const ended = status === "completed" || status === "aborted" || status === "failed";

  useEffect(() => {
    if (!windSettingsOpen) return;
    return () => onWindPreviewChange(null);
  }, [windSettingsOpen, onWindPreviewChange]);

  const openWindSettings = () => {
    onWindPreviewChange(windEnvironmentOf(mission));
    setWindSettingsOpen(true);
  };

  if (windSettingsOpen) {
    return (
      <WindEnvironmentSettingsSubpage
        sceneRef={props.sceneRef}
        mission={mission}
        onUpdateMission={onUpdateMission}
        onWindPreviewChange={onWindPreviewChange}
        windVisualization={windVisualization}
        onWindVisualizationChange={onWindVisualizationChange}
        onClose={() => {
          onWindPreviewChange(null);
          setWindSettingsOpen(false);
        }}
      />
    );
  }

  return (
    <div className="ms-inspector flex h-full min-h-0 flex-col gap-0 overflow-hidden" data-testid="ms-sim-panel">
      {!plan ? (
        <div className="px-4 py-3">
          <Alert variant="info" role="status">
            <InfoIcon className="size-5 shrink-0" aria-hidden="true" />
            <div className="grid min-w-0 flex-1 gap-1">
              <AlertTitle>Simulation locked</AlertTitle>
              <AlertDescription>{gateReason ?? "Add mission logic first."}</AlertDescription>
            </div>
          </Alert>
        </div>
      ) : (
        <Tabs
          className="flex min-h-0 flex-1 flex-col gap-0"
          value={activeTab}
          onValueChange={(v: unknown) => onTabChange(String(v))}
        >
          <div className="ms-pane-head sticky top-0 bg-card z-2 in-[.ms-inspector]:bg-card">
            <div className="ms-pane-tabs flex items-center justify-between gap-2 py-3 px-4 min-h-16 border-b border-border">
              <TabsList variant="filled" aria-label="Simulation views">
                <TabsTab value="details">Mission details</TabsTab>
                <TabsTab value="events">Events</TabsTab>
                {showConsole ? <TabsTab value="console">Console</TabsTab> : null}
              </TabsList>
            </div>
          </div>

          <TabsPanel value="details" className="min-h-0 flex-1 overflow-y-auto">
            <section
              className="flex flex-col gap-3 p-4 border-b border-border"
              aria-label="Simulation settings"
              data-testid="ms-sim-settings"
            >
              <div className="flex items-center gap-1" data-testid="ms-sim-settings-head">
                <div className="h6 m-0">Simulation settings</div>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="About simulation settings"
                  title="Adjust playback, motion, wind, and failure injection."
                >
                  <QuestionIcon aria-hidden="true" />
                </Button>
                <span className="flex-[1_1_auto]" />
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-expanded={settingsOpen}
                  aria-label={settingsOpen ? "Collapse simulation settings" : "Expand simulation settings"}
                  data-testid="ms-sim-settings-toggle"
                  onClick={() => onSettingsOpenChange(!settingsOpen)}
                >
                  {settingsOpen ? <CaretUpIcon aria-hidden="true" /> : <CaretDownIcon aria-hidden="true" />}
                </Button>
              </div>
              {settingsOpen ? (
                <div className="flex flex-col gap-3">
                  <SimulationSettingsForm
                    settings={settings}
                    maxSeq={mission.waypoints.length}
                    droneChoices={(plan.dronePlans ?? []).map((dronePlan) => ({
                      id: dronePlan.droneId,
                      name: dronePlan.droneName,
                    }))}
                    onChange={onSettingsChange}
                  />
                  <InspectorField label="Wind environment" labelId="ms-wind-enabled-label">
                    <div className="flex w-full items-center justify-end gap-3">
                      <Switch
                        checked={windEnvironment.enabled}
                        size="sm"
                        aria-labelledby="ms-wind-enabled-label"
                        data-testid="ms-wind-enabled"
                        onCheckedChange={(enabled: boolean) =>
                          onUpdateMission(
                            {
                              ...mission,
                              windEnvironment: {
                                ...windEnvironment,
                                enabled,
                              },
                            },
                            `Wind environment ${enabled ? "enabled" : "disabled"}.`,
                          )
                        }
                      >
                        <SwitchThumb />
                      </Switch>
                      <SkyTooltip>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Wind environment settings"
                          title="Wind environment settings"
                          data-testid="ms-wind-settings-open"
                          onClick={openWindSettings}
                        >
                          <GearIcon aria-hidden="true" />
                        </Button>
                      </SkyTooltip>
                    </div>
                  </InspectorField>
                </div>
              ) : null}
            </section>
            <SimulationDetails
              mission={mission}
              plan={plan}
              telemetry={telemetry}
              status={status}
              simT={simT}
              totalT={totalT}
              runIndex={runIndex}
              settings={settings}
            />
          </TabsPanel>

          <TabsPanel value="events" className="min-h-0 flex-1 overflow-y-auto">
            {fired.length === 0 ? (
              <div className="p-3">
                <Empty role="status">
                  <EmptyTitle role="heading" aria-level={3}>
                    No events yet
                  </EmptyTitle>
                  <EmptyDescription>
                    Events appear here during a run — waypoint arrivals, actions, and return home.
                  </EmptyDescription>
                </Empty>
              </div>
            ) : (
              <ol
                className="[list-style:none] m-4 flex flex-col gap-0 overflow-y-auto border border-border rounded-(--radius) bg-card-nested"
                aria-label="Simulation events"
              >
                {fired.map((ev, i) => (
                  <li key={`${ev.t}-${i}`}>
                    <button
                      type="button"
                      className=" w-full flex gap-2 items-baseline text-left px-3 py-2 border-b border-border cursor-pointer [&:hover]:bg-accent focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-1"
                      onClick={() => onSelectEvent(ev)}
                      aria-label={`Focus ${formatMeasurementText(ev.label, unitSystem)}`}
                    >
                      <span className="flex-[0.30_0.70] [font-variant-numeric:tabular-nums] text-muted-foreground">
                        {ev.t.toFixed(1)}s
                      </span>
                      <span className="flex-1">{formatMeasurementText(ev.label, unitSystem)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </TabsPanel>

          {showConsole ? (
            <TabsPanel value="console" className="min-h-0 flex-1 overflow-y-auto">
              {log.length === 0 ? (
                <Empty role="status" aria-label="Simulation console">
                  <EmptyTitle>Console is empty</EmptyTitle>
                  <EmptyDescription>Start a run to view console output.</EmptyDescription>
                </Empty>
              ) : (
                <ol
                  className="[list-style:none] m-0 p-2 flex flex-col gap-0.75 max-h-80 overflow-y-auto font-[ui-monospace,SFMono-Regular,Menlo,monospace] text-sm bg-background border border-border rounded-(--radius)"
                  aria-label="Simulation console"
                >
                  {log.map((line, i) => (
                    <li key={i} data-testid="ms-console-line">
                      <span className="ms-event-t flex-[0_0_auto] [font-variant-numeric:tabular-nums] text-muted-foreground">
                        [{line.t.toFixed(1)}s]
                      </span>{" "}
                      {line.text}
                    </li>
                  ))}
                </ol>
              )}
            </TabsPanel>
          ) : null}
        </Tabs>
      )}

      {plan && gateReason ? (
        <div className="px-4 py-3">
          <Alert variant="info" role="status">
            <InfoIcon className="size-5 shrink-0" aria-hidden="true" />
            <div className="grid min-w-0 flex-1 gap-1">
              <AlertDescription>{gateReason}</AlertDescription>
            </div>
          </Alert>
        </div>
      ) : null}

      {status === "completed" ? (
        <div className="px-4 py-3">
          <Alert variant={hasDroneFailures ? "warning" : "success"} role="status">
            {hasDroneFailures ? (
              <WarningIcon className="size-5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircleIcon className="size-5 shrink-0" aria-hidden="true" />
            )}
            <div className="grid min-w-0 flex-1 gap-1">
              <AlertTitle>
                {hasDroneFailures
                  ? `Mission run completed with failures on ${failedDroneNames.join(", ")}`
                  : "Mission run completed"}
              </AlertTitle>
              <AlertDescription>
                Restart to replay.
                {autoRestartIn !== null ? ` Restart simulation in ${autoRestartIn} seconds.` : null}
              </AlertDescription>
              {autoRestartIn !== null ? (
                <AlertAction className="ml-0 mt-2 self-start">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setAutoRestartIn(null)}
                    aria-label="Cancel automatic restart"
                  >
                    Cancel
                  </Button>
                </AlertAction>
              ) : null}
            </div>
          </Alert>
        </div>
      ) : null}
      {status === "failed" ? (
        <div className="px-4 py-3">
          <Alert variant="destructive" role="alert">
            <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
            <div className="grid min-w-0 flex-1 gap-1">
              <AlertTitle>Run failed</AlertTitle>
              <AlertDescription>
                Design preserved. Adjust settings or Restart.
                {autoRestartIn !== null ? ` Restart simulation in ${autoRestartIn} seconds.` : null}
              </AlertDescription>
              {autoRestartIn !== null ? (
                <AlertAction className="ml-0 mt-2 self-start">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setAutoRestartIn(null)}
                    aria-label="Cancel automatic restart"
                  >
                    Cancel
                  </Button>
                </AlertAction>
              ) : null}
            </div>
          </Alert>
        </div>
      ) : null}
      {status === "aborted" ? (
        <div className="px-4 py-3">
          <Alert variant="warning" role="status">
            <WarningIcon className="size-5 shrink-0" aria-hidden="true" />
            <div className="grid min-w-0 flex-1 gap-1">
              <AlertTitle>Run aborted by operator</AlertTitle>
              <AlertDescription>Not completed. Restart to replay.</AlertDescription>
            </div>
          </Alert>
        </div>
      ) : null}

      <div
        className="flex shrink-0 flex-wrap gap-1.5 py-2.5 px-3 border-t border-t-border bg-card"
        data-testid="ms-run-footer"
      >
        {!running && !paused ? (
          <Button
            size="default"
            variant="default"
            onClick={ended ? onRestart : onRun}
            disabled={!plan || gateReason !== null}
            aria-label={ended ? "Restart simulation" : "Run simulation"}
          >
            <PlayIcon aria-hidden="true" /> {ended ? "Restart" : "Run Simulation"}
          </Button>
        ) : null}
        {running ? (
          <>
            <Button size="default" variant="secondary" onClick={onPause} aria-label="Pause simulation">
              <PauseIcon aria-hidden="true" /> Pause
            </Button>
            <Button size="default" variant="destructive" onClick={onAbort} aria-label="Abort simulation">
              <StopIcon aria-hidden="true" weight="fill" /> Abort
            </Button>
          </>
        ) : null}
        {paused ? (
          <>
            <Button size="default" variant="default" onClick={onResume} aria-label="Resume simulation">
              <PlayIcon aria-hidden="true" /> Resume
            </Button>
            <Button size="default" variant="destructive" onClick={onAbort} aria-label="Abort simulation">
              <StopIcon aria-hidden="true" weight="fill" /> Abort
            </Button>
            <Button size="default" variant="ghost" onClick={onRestart} aria-label="Restart simulation">
              <ArrowCounterClockwiseIcon aria-hidden="true" /> Restart
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
