import { Button } from "skytrack-ui/button";
import { AirplaneLandingSplashIcon, InclusionIcon } from "@/ui/components/custom-icons";
import { zoneKindOf, type AvoidZone } from "@/domain/mission-model";

export function FlightZoneCard({ zone, onDelete }: { zone: AvoidZone; onDelete: () => void }) {
  const inclusion = zoneKindOf(zone) === "inclusion";
  const Icon = inclusion ? InclusionIcon : AirplaneLandingSplashIcon;
  const label = inclusion ? "Inclusion zone" : "No landing zone";
  return (
    <section className="rounded-lg border border-border bg-background p-3" aria-label={label}>
      <div className="flex items-center gap-2 font-medium">
        <Icon aria-hidden="true" />
        <span>{zone.label || label}</span>
      </div>
      <p className="my-2 text-sm text-muted-foreground">
        {inclusion
          ? `Draw routes and scan areas inside this box. Drag its green top handle to adjust the ${zone.heightM ?? 120} m height.`
          : "Overflight allowed; landing is blocked inside this boundary."}
      </p>
      <Button size="sm" variant="outline" onClick={onDelete}>
        Delete zone
      </Button>
    </section>
  );
}
