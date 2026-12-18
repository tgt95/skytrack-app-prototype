import { useState } from "react";
import {
  BatteryEmptyIcon,
  BatteryFullIcon,
  BatteryHighIcon,
  BatteryLowIcon,
  BatteryMediumIcon,
  CaretDownIcon,
  CaretUpIcon,
  DroneIcon,
  WifiHighIcon,
  WifiLowIcon,
  WifiMediumIcon,
  WifiXIcon,
} from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import type { StudioMission } from "@/domain/mission-model";
import {
  distanceToDisplay,
  distanceUnit,
  formatDistance,
  speedToDisplay,
  speedUnit,
  useMeasurementSystem,
} from "@/shared/measurement-units";
import type { Telemetry } from "./simulation-types";

interface TelemetryOverlayProps {
  mission: StudioMission;
  telemetry: Telemetry | null;
}

function compassDirection(degrees: number) {
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return directions[Math.round(degrees / 45) % directions.length] ?? "N";
}

function getBatteryAppearance(batteryPct: number) {
  if (!Number.isFinite(batteryPct)) return { Icon: BatteryMediumIcon, color: "text-muted-foreground" };
  if (batteryPct <= 0) return { Icon: BatteryEmptyIcon, color: "text-destructive" };
  if (batteryPct <= 20) return { Icon: BatteryLowIcon, color: "text-destructive" };
  if (batteryPct <= 50) return { Icon: BatteryMediumIcon, color: "text-warning" };
  if (batteryPct <= 80) return { Icon: BatteryHighIcon, color: "text-success" };
  return { Icon: BatteryFullIcon, color: "text-success" };
}

function getSignalAppearance(signal: string) {
  const normalized = signal.trim().toLowerCase();
  if (/(no signal|lost|disconnected|offline|none)/.test(normalized)) {
    return { Icon: WifiXIcon, color: "text-destructive" };
  }
  if (/(low|weak|poor)/.test(normalized)) return { Icon: WifiLowIcon, color: "text-warning" };
  if (/(medium|moderate|float|fair)/.test(normalized)) {
    return { Icon: WifiMediumIcon, color: "text-warning" };
  }
  if (/(high|strong|full|excellent|fixed)/.test(normalized)) {
    return { Icon: WifiHighIcon, color: "text-success" };
  }
  return { Icon: WifiMediumIcon, color: "text-muted-foreground" };
}

export function TelemetryOverlay({ mission, telemetry }: TelemetryOverlayProps) {
  const unitSystem = useMeasurementSystem();
  const [selectedDroneId, setSelectedDroneId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const drones = telemetry
    ? [
        {
          id: mission.droneId || mission.vehicle || "drone-1",
          label: mission.vehicle,
          telemetry,
        },
      ]
    : [];
  const selectedDrone = drones.find((drone) => drone.id === selectedDroneId) ?? drones[0];
  if (!selectedDrone) return null;

  return (
    <Tabs
      value={selectedDrone.id}
      onValueChange={(value) => setSelectedDroneId(value)}
      className="pointer-events-auto h-fit min-w-0 w-md self-end gap-0 rounded-(--radius) border border-border bg-background/75 text-foreground shadow-md backdrop-blur-sm dark:bg-background/70"
      data-testid="ms-telemetry"
    >
      <div className="flex items-center gap-2 border-b border-border px-2">
        <TabsList variant="line" size="sm" aria-label="Drone telemetry" className="min-w-0 border-b-0">
          {drones.map((drone) => {
            const battery = `${drone.telemetry.batteryPct.toFixed(0)}%`;
            const { Icon: BatteryIcon, color: batteryColor } = getBatteryAppearance(drone.telemetry.batteryPct);
            const { Icon: SignalIcon, color: signalColor } = getSignalAppearance(drone.telemetry.signal);

            return (
              <TabsTab
                className="inline-flex max-w-48 items-center gap-2"
                value={drone.id}
                key={drone.id}
                aria-label={
                  collapsed
                    ? `${drone.label}; signal quality ${drone.telemetry.signal}; battery ${battery}`
                    : drone.label
                }
              >
                <span className="min-w-0 truncate">{drone.label}</span>
                {collapsed ? (
                  <span className="inline-flex shrink-0 items-center gap-2">
                    <span
                      className={signalColor}
                      role="img"
                      aria-label={`Signal quality: ${drone.telemetry.signal}`}
                      title={`Signal: ${drone.telemetry.signal}`}
                    >
                      <SignalIcon aria-hidden="true" className="size-4" />
                    </span>
                    <span
                      className={batteryColor}
                      role="img"
                      aria-label={`Battery: ${battery}`}
                      title={`Battery: ${battery}`}
                    >
                      <BatteryIcon weight="fill" aria-hidden="true" className="size-4 shrink-0" />
                    </span>
                  </span>
                ) : null}
              </TabsTab>
            );
          })}
        </TabsList>
        <Button
          className="ml-auto shrink-0"
          variant="ghost"
          size="icon-xs"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand telemetry" : "Collapse telemetry"}
          data-testid="ms-telemetry-toggle"
          onClick={() => setCollapsed((value) => !value)}
        >
          {collapsed ? <CaretUpIcon aria-hidden="true" /> : <CaretDownIcon aria-hidden="true" />}
        </Button>
      </div>
      {drones.map((drone) => {
        const yaw = ((drone.telemetry.yawDeg % 360) + 360) % 360;
        const summary = [
          ["YAW", `${String(Math.round(yaw)).padStart(3, "0")}° ${compassDirection(yaw)}`],
          ["TIME", `${drone.telemetry.t.toFixed(1)} s`],
          ["ALT", `${distanceToDisplay(drone.telemetry.altM, unitSystem).toFixed(1)} ${distanceUnit(unitSystem)}`],
          ["SPD", `${speedToDisplay(drone.telemetry.speedMS, unitSystem).toFixed(1)} ${speedUnit(unitSystem)}`],
        ];
        const battery = `${drone.telemetry.batteryPct.toFixed(0)}%`;
        const { Icon: BatteryIcon, color: batteryColor } = getBatteryAppearance(drone.telemetry.batteryPct);
        const { Icon: SignalIcon, color: signalColor } = getSignalAppearance(drone.telemetry.signal);

        return (
          <TabsPanel value={drone.id} key={drone.id} className="p-0">
            {!collapsed ? (
              <div
                className="grid grid-cols-3 gap-x-4 gap-y-1 px-3 py-2"
                role="group"
                aria-label="Drone status"
                data-testid="ms-telemetry-status"
              >
                <span
                  className="inline-flex min-w-0 items-center gap-1.5 sub-heading text-xs"
                  role="group"
                  aria-label={`Vehicle mode: ${drone.telemetry.mode}`}
                  title={drone.telemetry.mode}
                >
                  <DroneIcon aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">{drone.telemetry.mode}</span>
                </span>
                <span
                  className={`inline-flex min-w-0 items-center gap-1.5 text-xs ${signalColor}`}
                  role="group"
                  aria-label={`Signal quality: ${drone.telemetry.signal}`}
                  title={drone.telemetry.signal}
                >
                  <SignalIcon aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">{drone.telemetry.signal}</span>
                </span>
                <span
                  className={`inline-flex min-w-0 items-center gap-1.5 text-xs ${batteryColor}`}
                  role="group"
                  aria-label={`Battery: ${battery}`}
                  title={battery}
                >
                  <BatteryIcon weight="fill" aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">{battery}</span>
                </span>
              </div>
            ) : null}
            {collapsed ? (
              <dl
                className="m-0 grid min-w-0 grid-cols-2 gap-x-3 gap-y-1 px-3 py-2 [@media_(min-width:_80rem)]:grid-cols-4"
                aria-label="Collapsed drone telemetry summary"
                data-testid="ms-telemetry-summary"
              >
                {summary.map(([label, value]) => (
                  <div className="flex min-w-0 items-baseline gap-1" key={label}>
                    <dt className="shrink-0 text-[0.625rem] font-medium tracking-wide text-muted-foreground">
                      {label}
                    </dt>
                    <dd className="m-0 truncate text-xs font-mono font-medium tabular-nums" title={value}>
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <dl className="m-0 grid grid-cols-3 gap-x-4 gap-y-1 px-3 py-2 [@media_(max-width:_80rem)]:grid-cols-2">
                <div className="flex min-w-0 flex-row gap-2">
                  <dt className="text-xs sub-heading w-full max-w-10">ROLL</dt>
                  <dd className="m-0 truncate text-xs font-mono font-medium tabular-nums">
                    {drone.telemetry.rollDeg.toFixed(1)}°
                  </dd>
                </div>
                <div className="flex min-w-0 flex-row gap-2">
                  <dt className="text-xs sub-heading w-full max-w-10">PITCH</dt>
                  <dd className="m-0 truncate text-xs font-mono font-medium tabular-nums">
                    {drone.telemetry.pitchDeg.toFixed(1)}°
                  </dd>
                </div>
                <div className="flex min-w-0 flex-row gap-2">
                  <dt className="text-xs sub-heading w-full max-w-10">YAW</dt>
                  <dd className="m-0 truncate text-xs font-mono font-medium tabular-nums">
                    {drone.telemetry.yawDeg.toFixed(1)}°
                  </dd>
                </div>
                <div className="flex min-w-0 flex-row gap-2">
                  <dt className="text-xs sub-heading w-full max-w-10">ALT</dt>
                  <dd className="m-0 truncate text-xs font-mono font-medium tabular-nums">
                    {distanceToDisplay(drone.telemetry.altM, unitSystem).toFixed(1)} {distanceUnit(unitSystem)}
                  </dd>
                </div>
                <div className="flex min-w-0 flex-row gap-2">
                  <dt className="text-xs sub-heading w-full max-w-10">SPEED</dt>
                  <dd className="m-0 truncate text-xs font-mono font-medium tabular-nums">
                    {speedToDisplay(drone.telemetry.speedMS, unitSystem).toFixed(2)} {speedUnit(unitSystem)}
                  </dd>
                </div>
                <div className="flex min-w-0 flex-row gap-2">
                  <dt className="text-xs sub-heading w-full max-w-10">HOME</dt>
                  <dd className="m-0 truncate text-xs font-mono font-medium tabular-nums">
                    {formatDistance(drone.telemetry.homeDistM, unitSystem)}
                  </dd>
                </div>
              </dl>
            )}
          </TabsPanel>
        );
      })}
    </Tabs>
  );
}
