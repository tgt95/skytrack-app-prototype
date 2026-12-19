import { useEffect, useMemo, useState } from "react";
import { Badge } from "skytrack-ui/badge";
import MissionPreviewControls from "./mission-preview-controls";
import MissionPreviewMap from "./mission-preview-map";
import { MISSION_DRONE_COLOR_HEX, type StudioMission } from "@/domain/mission-model";
import { formatDurationClock } from "@/shared/date-time";
import {
  buildPreview,
  previewDronePosesFromPlan,
  previewPhotoCaptureAt,
  previewPhotoCaptureFromPlan,
  previewPositionAt,
  type PreviewDronePose,
} from "./mission-preview-model";
export { previewPhotoCaptureAt, previewPositionAt, previewPositionsAt } from "./mission-preview-model";

export interface MissionPreviewProps {
  mission: StudioMission;
  onSelectWaypoint: (id: string) => void;
  previewPositionRef: { current: { x: number; y: number; z: number } | null };
  previewFleetPositionsRef?: { current: PreviewDronePose[] };
  previewCaptureRef: { current: string | null };
}

export default function MissionPreview({
  mission,
  onSelectWaypoint,
  previewPositionRef,
  previewFleetPositionsRef,
  previewCaptureRef,
}: MissionPreviewProps) {
  const [showPhotoScanDemo, setShowPhotoScanDemo] = useState(true);
  const preview = useMemo(() => buildPreview(mission, showPhotoScanDemo), [mission, showPhotoScanDemo]);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    setTime((current) => Math.min(current, preview.duration));
    if (preview.duration === 0) setPlaying(false);
  }, [preview.duration]);

  useEffect(() => {
    if (time >= preview.duration) setPlaying(false);
  }, [time, preview.duration]);

  useEffect(() => {
    if (!playing || preview.duration === 0) return;
    const timer = window.setInterval(() => {
      setTime((current) => {
        return Math.min(preview.duration, current + 0.1 * speed);
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [playing, preview.duration, speed]);

  const dronePositions = useMemo<PreviewDronePose[]>(() => {
    if (preview.transferBlocked) return [];
    if (preview.plan) return previewDronePosesFromPlan(preview.plan, time);
    const single = previewPositionAt(mission, time, showPhotoScanDemo);
    if (!single) return [];
    const primary = mission.drones?.[0];
    return [
      {
        droneId: primary?.id ?? "primary",
        droneName: primary?.name ?? mission.vehicle ?? "Drone",
        colorToken: primary?.colorToken ?? "blue",
        position: single,
        heading: 0,
      },
    ];
  }, [mission, preview.plan, preview.transferBlocked, showPhotoScanDemo, time]);
  const dronePosition = dronePositions[0]?.position ?? null;
  const activePhotoCaptureId = useMemo(() => {
    if (preview.transferBlocked) return null;
    if (preview.plan) return previewPhotoCaptureFromPlan(preview.plan, time, showPhotoScanDemo);
    return previewPhotoCaptureAt(mission, time, showPhotoScanDemo);
  }, [mission, preview.plan, preview.transferBlocked, showPhotoScanDemo, time]);

  useEffect(() => {
    previewPositionRef.current = dronePosition;
    if (previewFleetPositionsRef) previewFleetPositionsRef.current = dronePositions;
  }, [dronePosition, dronePositions, previewFleetPositionsRef, previewPositionRef]);
  useEffect(() => {
    previewCaptureRef.current = activePhotoCaptureId;
  }, [activePhotoCaptureId, previewCaptureRef]);
  useEffect(
    () => () => {
      previewPositionRef.current = null;
      if (previewFleetPositionsRef) previewFleetPositionsRef.current = [];
      previewCaptureRef.current = null;
    },
    [previewCaptureRef, previewFleetPositionsRef, previewPositionRef],
  );

  const togglePlayback = () => {
    if (time >= preview.duration) setTime(0);
    setPlaying((current) => !current);
  };
  const scrubToTime = (next: number | readonly number[]) => {
    const first = Array.isArray(next) ? next[0] : next;
    if (typeof first !== "number" || !Number.isFinite(first) || preview.duration <= 0) return;
    setPlaying(false);
    setTime(Math.min(Math.max((first / 1000) * preview.duration, 0), preview.duration));
  };

  const activeEvent = [...preview.events].reverse().find((event) => event.time <= time);
  const scrub = preview.duration > 0 ? Math.round((time / preview.duration) * 1000) : 0;
  const activeWaypointId = activeEvent?.waypoint.id ?? null;
  const isMultiDrone = preview.droneRoutes.length > 1;

  return (
    <section
      className="ms-preview flex flex-col gap-4 w-full min-w-0 box-border max-w-240 m-[0_auto] text-foreground *:min-w-0 *:box-border"
      aria-label="Mission route preview"
      data-testid="ms-preview"
    >
      <MissionPreviewMap
        mission={mission}
        rows={preview.rows}
        dronePosition={dronePosition}
        droneRoutes={preview.droneRoutes}
        dronePositions={dronePositions}
      />

      <MissionPreviewControls
        showPhotoScanDemo={showPhotoScanDemo}
        onPhotoScanDemoChange={setShowPhotoScanDemo}
        playing={playing}
        onPlayToggle={togglePlayback}
        scrub={scrub}
        duration={preview.duration}
        speed={speed}
        onScrubChange={scrubToTime}
        onSpeedChange={setSpeed}
        formattedTime={formatDurationClock(time, { padMinutes: true })}
        formattedDuration={formatDurationClock(preview.duration, {
          padMinutes: true,
        })}
      />

      <p
        className="m-0 p-3 border border-border rounded-(--radius) bg-card text-sm"
        aria-live="polite"
        data-testid="ms-preview-current-event"
      >
        {preview.transferBlocked
          ? "Preview unavailable: an Avoid zone blocks a route transfer. Adjust the route or Avoid zone to preview flight timing."
          : (activeEvent?.label ??
            (preview.rows.length ? "Take-off at Home" : "Add waypoints to preview this mission."))}
      </p>

      <div className="flex flex-col gap-2">
        <div className="flex justify-between gap-2">
          <div className="font-medium">Waypoints in flight order</div>
          <Badge count={`${preview.rows.length} waypoint${preview.rows.length === 1 ? "" : "s"}`} variant="outline" />
        </div>
        <div className="overflow-x-auto border border-border rounded-(--radius)" data-testid="ms-preview-tablewrap">
          <table className="w-full border-collapse text-xs" aria-label="Waypoints in flight order">
            <thead>
              <tr>
                <th
                  className="py-1.5 px-2.5 text-left border-b border-b-border whitespace-nowrap text-[0.6875rem] text-muted-foreground bg-muted"
                  scope="col"
                >
                  #
                </th>
                {isMultiDrone ? (
                  <th
                    className="py-1.5 px-2.5 text-left border-b border-b-border whitespace-nowrap text-[0.6875rem] text-muted-foreground bg-muted"
                    scope="col"
                  >
                    Drone
                  </th>
                ) : null}
                <th
                  className="py-1.5 px-2.5 text-left border-b border-b-border whitespace-nowrap text-[0.6875rem] text-muted-foreground bg-muted"
                  scope="col"
                >
                  X
                </th>
                <th
                  className="py-1.5 px-2.5 text-left border-b border-b-border whitespace-nowrap text-[0.6875rem] text-muted-foreground bg-muted"
                  scope="col"
                >
                  Y
                </th>
                <th
                  className="py-1.5 px-2.5 text-left border-b border-b-border whitespace-nowrap text-[0.6875rem] text-muted-foreground bg-muted"
                  scope="col"
                >
                  Z
                </th>
                <th
                  className="py-1.5 px-2.5 text-left border-b border-b-border whitespace-nowrap text-[0.6875rem] text-muted-foreground bg-muted"
                  scope="col"
                >
                  Action
                </th>
                <th
                  className="py-1.5 px-2.5 text-left border-b border-b-border whitespace-nowrap text-[0.6875rem] text-muted-foreground bg-muted"
                  scope="col"
                >
                  T+
                </th>
              </tr>
            </thead>
            <tbody>
              {preview.rows.map(({ waypoint, time: arrivalTime, droneName, colorToken }, index) => {
                const isActive = activeWaypointId === waypoint.id;
                const isLast = index === preview.rows.length - 1;
                const cellClassName = [
                  "py-1.5 px-2.5 text-left border-b border-b-border whitespace-nowrap",
                  isLast ? "[border-bottom:0]" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                const selectRow = () => {
                  onSelectWaypoint(waypoint.id);
                  setPlaying(false);
                  setTime(arrivalTime);
                };
                return (
                  <tr
                    key={waypoint.id}
                    data-seq={waypoint.seq}
                    tabIndex={0}
                    aria-selected={isActive}
                    className={[
                      "cursor-pointer hover:bg-(--accent) focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:-outline-offset-2",
                      isActive ? "bg-[color-mix(in_srgb,var(--primary)_9%,var(--card))]" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    data-testid={`ms-preview-waypoint-${waypoint.seq}`}
                    onClick={selectRow}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        selectRow();
                      }
                    }}
                  >
                    <td className={cellClassName}>{waypoint.seq}</td>
                    {isMultiDrone ? (
                      <td className={cellClassName}>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor: colorToken ? MISSION_DRONE_COLOR_HEX[colorToken] : undefined,
                            }}
                            aria-hidden="true"
                          />
                          <span>{droneName ?? "—"}</span>
                        </span>
                      </td>
                    ) : null}
                    <td className={cellClassName}>{Math.round(waypoint.x * 10) / 10}</td>
                    <td className={cellClassName}>{Math.round(waypoint.y * 10) / 10}</td>
                    <td className={cellClassName}>{Math.round(waypoint.z * 10) / 10}</td>
                    <td className={cellClassName}>
                      {waypoint.actions.length
                        ? waypoint.actions.map((action) => action.label).join(" · ")
                        : "Fly to point"}
                    </td>
                    <td className={cellClassName}>{formatDurationClock(arrivalTime, { padMinutes: true })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
