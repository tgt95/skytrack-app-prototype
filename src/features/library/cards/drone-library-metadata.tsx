import { ArchiveIcon } from "@phosphor-icons/react";
import { DEFAULT_DRONE_GEOMETRY, getDronePayloads } from "@/domain/drone-geometry";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import { SkyTooltip } from "@/ui/components/sky-tooltip";

export function DroneLibraryMetadata({ drone }: { drone: WorkspaceDroneProfile }) {
  const payloads = getDronePayloads(drone.geometry ?? DEFAULT_DRONE_GEOMETRY);
  const payloadMassKg = payloads.reduce((total, payload) => {
    return total + (Number.isFinite(payload.massKg) ? payload.massKg : 0);
  }, 0);
  const payload =
    payloads.length > 0
      ? `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(payloadMassKg)} kg`
      : "Not specified";

  return (
    <span
      className="flex items-center text-sm text-muted-foreground"
      data-testid={`ms-drone-card-summary-${drone.id}`}
      aria-label="Payload mass"
    >
      <SkyTooltip content={payload === "Not specified" ? "Payload mass not specified" : `Payload mass: ${payload}`}>
        <span
          className="inline-flex items-center gap-1"
          aria-label={payload === "Not specified" ? "Payload not specified" : `Payload mass: ${payload}`}
        >
          <ArchiveIcon aria-hidden="true" className="size-4" />
          {payload}
        </span>
      </SkyTooltip>
    </span>
  );
}
