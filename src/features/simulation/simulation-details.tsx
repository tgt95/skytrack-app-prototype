import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "skytrack-ui/accordion";
import { Progress, ProgressIndicator, ProgressTrack } from "skytrack-ui/progress";
import { equivalentWindSpeedFromForce, windEnvironmentOf, type StudioMission } from "@/domain/mission-model";
import type { SimPlan, SimSettings, SimStatus, Telemetry } from "./simulation-types";
import {
  distanceToDisplay,
  distanceUnit,
  formatDistance,
  speedToDisplay,
  speedUnit,
  useMeasurementSystem,
} from "@/shared/measurement-units";

export interface SimulationDetailsProps {
  mission: StudioMission;
  plan: SimPlan;
  telemetry: Telemetry | null;
  status: SimStatus;
  simT: number;
  totalT: number;
  runIndex: number;
  settings: SimSettings;
}

export default function SimulationDetails({
  mission,
  plan,
  telemetry,
  status,
  simT,
  totalT,
  runIndex,
  settings,
}: SimulationDetailsProps) {
  const unitSystem = useMeasurementSystem();
  const wind = windEnvironmentOf(mission);
  const windSpeedMS = wind.controlBy === "force" ? equivalentWindSpeedFromForce(wind.forceN) : wind.speedMS;
  const running = status === "running";
  const paused = status === "paused";
  const pct = totalT > 0 ? Math.min(100, (simT / totalT) * 100) : 0;
  const currentSeq = telemetry?.targetSeq ?? null;
  return (
    <>
      <Accordion
        aria-label="Route details"
        multiple
        defaultValue={["route"]}
        // className='px-4'
      >
        <AccordionItem value="route">
          <AccordionHeader>
            <AccordionTrigger className="px-4">Route — {mission.waypoints.length} waypoints</AccordionTrigger>
          </AccordionHeader>
          <AccordionPanel className="px-4 pb-3">
            <Progress value={pct} aria-label="Route progress" className="my-3">
              <ProgressTrack>
                <ProgressIndicator />
              </ProgressTrack>
            </Progress>
            <p className="ms-hint m-0 text-xs text-muted-foreground leading-[1.5]" data-testid="ms-route-progress">
              {pct.toFixed(0)}% · {formatDistance(plan.totalDist, unitSystem)} · run {runIndex + 1}/{settings.runTimes}
            </p>
            <ol
              className=" [list-style:none] mt-2 -mx-1.5 mb-0 p-0 flex flex-col gap-0.5 max-h-65 overflow-y-auto text-sm"
              data-testid="ms-route-list"
            >
              {mission.waypoints.map((wp) => (
                <li
                  key={wp.id}
                  className={[
                    currentSeq === wp.seq && (running || paused) ? "is-active" : "",
                    "flex flex-col gap-px py-0.75 px-1.5 rounded-(--radius) [&.is-active]:bg-(--accent) [&.is-active]:text-(--primary) [&.is-active]:font-semibold",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  data-testid="ms-route-item"
                >
                  <span>
                    {wp.seq} — ({distanceToDisplay(wp.x, unitSystem).toFixed(1)},{" "}
                    {distanceToDisplay(wp.y, unitSystem).toFixed(1)}, {distanceToDisplay(wp.z, unitSystem).toFixed(1)}{" "}
                    {distanceUnit(unitSystem)})
                  </span>
                  {wp.actions.length > 0 ? (
                    <span className="ms-hint m-0 text-xs text-muted-foreground leading-[1.5]">
                      {wp.actions.map((a) => a.label).join(" · ")}
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
            <p className="ms-hint m-0 text-xs text-muted-foreground leading-[1.5]">
              END — {mission.returnHomeOnEnd ? "Return home" : "Land in place"}
            </p>
          </AccordionPanel>
        </AccordionItem>
      </Accordion>
      <p className="px-4 text-xs text-muted-foreground">
        {settings.runTimes}× run · {settings.speedFactor.toFixed(2).replace(/\.?0+$/, "")}× speed ·{" "}
        {wind.enabled ? `wind ${speedToDisplay(windSpeedMS, unitSystem)} ${speedUnit(unitSystem)} · ` : "wind off · "}
        {settings.reducedMotion ? "reduced motion" : "full motion"}
        {settings.mockFailureAtSeq > 0 ? ` · failure at WP ${settings.mockFailureAtSeq}` : ""}
      </p>
    </>
  );
}
