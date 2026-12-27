import type { DroneGeometry } from "@/domain/drone-geometry";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";
import { DroneThumbnailImage } from "@/features/library/drone-profile/preview/drone-thumbnail-cache";

export interface DroneChoiceOption {
  value: string;
  label: string;
  thumbnailDataUrl?: string;
  geometry?: DroneGeometry;
  sensors?: DroneSensorProfile[];
  archetype?: string;
  airframe?: string;
}

export function formatDroneAccessoriesInfo(choice: DroneChoiceOption): string {
  if (choice.value.startsWith("legacy:")) return "Legacy mission vehicle";
  const enabledSensors = (choice.sensors ?? []).filter((sensor) => sensor.enabled);
  const sensorLabels = Array.from(
    new Set(
      enabledSensors.map((sensor) => {
        const raw = sensor.sensorType.trim();
        if (!raw) return "";
        if (raw.toLowerCase() === "lidar") return "LiDAR";
        if (raw.toLowerCase() === "rgb" || raw.toLowerCase() === "camera") return "RGB Camera";
        if (raw.toLowerCase() === "rgbd") return "RGB-D";
        if (raw.toLowerCase() === "imu") return "IMU";
        return raw.charAt(0).toUpperCase() + raw.slice(1).replace(/[-_]+/g, " ");
      }),
    ),
  ).filter(Boolean);
  if (sensorLabels.length > 0) return sensorLabels.join(" · ");
  if (choice.airframe && choice.airframe.trim() && choice.airframe !== "Unknown airframe") return choice.airframe;
  return "No accessories configured";
}

export function DroneChoiceThumbnail({ choice, size = "sm" }: { choice: DroneChoiceOption; size?: "sm" | "lg" }) {
  const isLarge = size === "lg";
  return (
    <span
      className={
        isLarge
          ? "grid size-14 shrink-0 place-items-center overflow-hidden rounded-(--radius) border border-border bg-muted text-muted-foreground"
          : "grid size-9 shrink-0 place-items-center overflow-hidden rounded-(--radius) border border-border bg-muted text-muted-foreground"
      }
      aria-hidden="true"
    >
      <DroneThumbnailImage
        thumbnailDataUrl={choice.thumbnailDataUrl}
        geometry={choice.geometry}
        sensors={choice.sensors}
        archetype={choice.archetype}
        className="size-full object-contain p-0.5"
      />
    </span>
  );
}

export function DroneChoiceOptionContent({ choice, isSelected }: { choice: DroneChoiceOption; isSelected: boolean }) {
  const accessoriesInfo = formatDroneAccessoriesInfo(choice);
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <DroneChoiceThumbnail choice={choice} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={isSelected ? "truncate font-semibold" : "truncate font-medium"}>{choice.label}</span>
        <span className="truncate text-xs text-muted-foreground" title={accessoriesInfo}>
          {accessoriesInfo}
        </span>
      </span>
    </span>
  );
}
