import {
  getMissionHome,
  getMissionLandingPoint,
  groupMissionDroneHomes,
  MISSION_DRONE_COLOR_HEX,
  type StudioMission,
} from "@/domain/mission-model";
import type { PreviewBuild, PreviewDronePose, PreviewRoute } from "./mission-preview-model";

interface MissionPreviewMapProps {
  mission: StudioMission;
  rows: PreviewBuild["rows"];
  dronePosition: { x: number; y: number; z: number } | null;
  droneRoutes?: PreviewRoute[];
  dronePositions?: PreviewDronePose[];
}

export default function MissionPreviewMap({
  mission,
  rows,
  dronePosition,
  droneRoutes = [],
  dronePositions = [],
}: MissionPreviewMapProps) {
  const home = getMissionHome(mission);
  const landing = getMissionLandingPoint(mission) ?? mission.spawn;
  const homeGroups = (mission.drones?.length ?? 0) > 1 ? groupMissionDroneHomes(mission) : [];
  const boundsPoints = [
    home,
    ...homeGroups.map((group) => group.point),
    ...(mission.returnHomeOnEnd ? [landing] : []),
    ...mission.waypoints,
    ...mission.areas.flatMap((area) => area.points),
    ...droneRoutes.flatMap((route) => route.points),
  ];
  const bounds = boundsPoints.length
    ? {
        minX: Math.min(...boundsPoints.map((point) => point.x)),
        maxX: Math.max(...boundsPoints.map((point) => point.x)),
        minY: Math.min(...boundsPoints.map((point) => point.y)),
        maxY: Math.max(...boundsPoints.map((point) => point.y)),
      }
    : { minX: -1, maxX: 1, minY: -1, maxY: 1 };
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanY = Math.max(1, bounds.maxY - bounds.minY);
  const project = (x: number, y: number) => ({
    x: 30 + ((x - bounds.minX) / spanX) * 580,
    y: 24 + ((bounds.maxY - y) / spanY) * 232,
  });
  const isMultiDrone = droneRoutes.length > 1 || dronePositions.length > 1;
  const activeMarkers: PreviewDronePose[] =
    dronePositions.length > 0
      ? dronePositions
      : dronePosition
        ? [
            {
              droneId: "primary",
              droneName: mission.vehicle || "Drone",
              colorToken: "blue",
              position: dronePosition,
              heading: 0,
            },
          ]
        : [];
  const homePosition = project(home.x, home.y);
  const landingPosition = project(landing.x, landing.y);
  const hasFleetRoutes = droneRoutes.length > 0;

  return (
    <div
      className="relative min-h-55 overflow-hidden border border-border rounded-(--radius) bg-[color-mix(in_srgb,var(--muted)_28%,var(--background))]"
      role="img"
      aria-label="Mini map of areas and flight path"
    >
      <svg
        className="block w-full h-full min-h-55"
        viewBox="0 0 640 280"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        {Array.from({ length: 9 }, (_, index) => (
          <line
            key={`v${index}`}
            x1={index * 80}
            y1="0"
            x2={index * 80}
            y2="280"
            className="ms-preview-grid-line stroke-(--border) stroke-1 opacity-[0.75]"
          />
        ))}
        {Array.from({ length: 5 }, (_, index) => (
          <line
            key={`h${index}`}
            x1="0"
            y1={index * 70}
            x2="640"
            y2={index * 70}
            className="ms-preview-grid-line stroke-(--border) stroke-1 opacity-[0.75]"
          />
        ))}
        {mission.areas.map((area) => {
          const areaDrone = mission.drones?.find((drone) => drone.id === area.assignedDroneId);
          const stroke = areaDrone ? MISSION_DRONE_COLOR_HEX[areaDrone.colorToken] : undefined;
          return (
            <polygon
              key={area.id}
              points={area.points
                .map((point) => {
                  const p = project(point.x, point.y);
                  return `${p.x},${p.y}`;
                })
                .join(" ")}
              style={
                stroke
                  ? {
                      stroke,
                      fill: `color-mix(in srgb, ${stroke} 12%, transparent)`,
                    }
                  : undefined
              }
              className="fill-[color-mix(in_srgb,var(--primary)_12%,transparent)] stroke-(--primary) stroke-2 [stroke-dasharray:6_4]"
              data-testid="ms-preview-area"
            />
          );
        })}
        {hasFleetRoutes
          ? droneRoutes.map((route) => {
              const stroke = MISSION_DRONE_COLOR_HEX[route.colorToken];
              const polyPoints = route.points
                .map((point) => {
                  const p = project(point.x, point.y);
                  return `${p.x},${p.y}`;
                })
                .join(" ");
              return (
                <g key={route.droneId} data-testid={`ms-preview-route-${route.droneId}`}>
                  {route.points.length >= 2 ? (
                    <polyline
                      points={polyPoints}
                      fill="none"
                      stroke={stroke}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      data-testid="ms-preview-route-line"
                    />
                  ) : null}
                  {route.waypoints.map(({ waypoint }) => {
                    const point = project(waypoint.x, waypoint.y);
                    return (
                      <g key={waypoint.id}>
                        {waypoint.actions.some((action) => action.kind === "photo") ? (
                          <circle
                            cx={point.x}
                            cy={point.y}
                            r="11"
                            className="fill-none stroke-[#21ba91] stroke-2"
                            data-testid="ms-preview-photo-ring"
                          />
                        ) : null}
                        <circle
                          cx={point.x}
                          cy={point.y}
                          r="6"
                          fill={isMultiDrone ? stroke : undefined}
                          className="fill-(--primary) stroke-(--background) stroke-3"
                          data-testid="ms-preview-waypoint-dot"
                        />
                        <text
                          x={point.x + 9}
                          y={point.y - 8}
                          className="fill-(--foreground) [font:700_0.6875rem/1_system-ui,sans-serif] [paint-order:stroke] stroke-(--background) stroke-[3px]"
                          data-testid="ms-preview-map-label"
                        >
                          {waypoint.seq}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })
          : rows.map(({ waypoint }, index) => {
              const point = project(waypoint.x, waypoint.y);
              const next = rows[index + 1]?.waypoint;
              const nextPoint = next ? project(next.x, next.y) : null;
              return (
                <g key={waypoint.id}>
                  {nextPoint ? (
                    <line
                      x1={point.x}
                      y1={point.y}
                      x2={nextPoint.x}
                      y2={nextPoint.y}
                      className="stroke-(--primary) stroke-3 [stroke-linecap:round]"
                      data-testid="ms-preview-route-line"
                    />
                  ) : null}
                  {waypoint.actions.some((action) => action.kind === "photo") ? (
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r="11"
                      className="fill-none stroke-[#21ba91] stroke-2"
                      data-testid="ms-preview-photo-ring"
                    />
                  ) : null}
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r="6"
                    className="fill-(--primary) stroke-(--background) stroke-3"
                    data-testid="ms-preview-waypoint-dot"
                  />
                  <text
                    x={point.x + 9}
                    y={point.y - 8}
                    className="fill-(--foreground) [font:700_0.6875rem/1_system-ui,sans-serif] [paint-order:stroke] stroke-(--background) stroke-[3px]"
                    data-testid="ms-preview-map-label"
                  >
                    {waypoint.seq}
                  </text>
                </g>
              );
            })}
        {homeGroups.length > 0 ? (
          homeGroups.map((group) => {
            const p = project(group.point.x, group.point.y);
            const first = group.drones[0];
            const isMergedAll = group.drones.length > 1 && group.drones.length === (mission.drones?.length ?? 0);
            const stroke = isMergedAll || !first ? undefined : MISSION_DRONE_COLOR_HEX[first.colorToken];
            const shortLabel =
              group.drones.length > 1 ? `H · ${group.drones.length} drones` : `H · ${first?.name ?? "Drone"}`;
            return (
              <g
                key={`home-${group.key}`}
                data-testid={group.includesPrimary ? "ms-preview-home-marker" : `ms-preview-home-marker-${group.key}`}
                transform={`translate(${p.x} ${p.y})`}
              >
                <circle r="9" stroke={stroke} className="fill-(--card) stroke-(--primary) stroke-2" />
                <text
                  x="12"
                  y="4"
                  className="fill-(--foreground) [font:700_0.625rem/1_system-ui,sans-serif] [paint-order:stroke] stroke-(--background) stroke-[3px]"
                >
                  {shortLabel}
                </text>
              </g>
            );
          })
        ) : (
          <g data-testid="ms-preview-home-marker" transform={`translate(${homePosition.x} ${homePosition.y})`}>
            <circle r="10" className="fill-(--card) stroke-(--primary) stroke-2" />
            <text
              x="12"
              y="4"
              className="fill-(--foreground) [font:700_0.625rem/1_system-ui,sans-serif] [paint-order:stroke] stroke-(--background) stroke-[3px]"
            >
              HOME
            </text>
          </g>
        )}
        {mission.returnHomeOnEnd && (landing.x !== home.x || landing.y !== home.y) ? (
          <g data-testid="ms-preview-safe-landing" transform={`translate(${landingPosition.x} ${landingPosition.y})`}>
            <circle r="9" className="fill-(--success) stroke-(--background) stroke-2" />
            <text
              x="12"
              y="4"
              className="fill-(--foreground) [font:700_0.625rem/1_system-ui,sans-serif] [paint-order:stroke] stroke-(--background) stroke-[3px]"
            >
              LAND
            </text>
          </g>
        ) : null}
        {activeMarkers.map((marker) => {
          const p = project(marker.position.x, marker.position.y);
          const color = isMultiDrone ? MISSION_DRONE_COLOR_HEX[marker.colorToken] : "#ed6b3c";
          const headingDeg = (marker.heading * 180) / Math.PI;
          return (
            <g
              key={marker.droneId}
              data-testid={isMultiDrone ? `ms-preview-drone-marker-${marker.droneId}` : "ms-preview-drone-marker"}
              data-drone-marker="true"
              transform={`translate(${p.x} ${p.y})`}
            >
              <g transform={`rotate(${headingDeg})`}>
                <circle r="11" fill={color} className="stroke-[#fff] stroke-2" />
                <path d="M0 -7 L4.5 4.5 L0 2 L-4.5 4.5 Z" className="fill-[#fff]" />
              </g>
              {isMultiDrone ? (
                <text
                  x="14"
                  y="4"
                  className="fill-(--foreground) [font:700_0.625rem/1_system-ui,sans-serif] [paint-order:stroke] stroke-(--background) stroke-[3px]"
                >
                  {marker.droneName}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <span
        className="absolute left-2.5 bottom-2 py-1 px-1.75 rounded-(--radius) bg-[color-mix(in_srgb,var(--card)_92%,transparent)] text-muted-foreground text-[0.625rem]"
        data-testid="ms-preview-map-caption"
      >
        {isMultiDrone ? `Fleet overview · ${droneRoutes.length} drones` : "Route overview · photo points highlighted"}
      </span>
    </div>
  );
}
