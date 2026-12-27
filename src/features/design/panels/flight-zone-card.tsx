import { ArrowsOutCardinalIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { AirplaneLandingSplashIcon, InclusionIcon } from "@/ui/components/custom-icons";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { zoneKindOf, type AvoidZone } from "@/domain/mission-model";

export function FlightZoneCard({
  zone,
  onDelete,
  onEdit,
  onMove,
}: {
  zone: AvoidZone;
  onDelete: () => void;
  onEdit?: () => void;
  onMove?: () => void;
}) {
  const inclusion = zoneKindOf(zone) === "inclusion";
  const Icon = inclusion ? InclusionIcon : AirplaneLandingSplashIcon;
  const label = inclusion ? "Inclusion zone" : "No landing zone";
  return (
    <section
      className="ms-card border border-border rounded-(--radius) bg-background gap-3 ms-object-block p-0"
      aria-label={label}
    >
      <div className="ms-route-head flex gap-1 flex-row items-center min-w-0 p-3 max-sm:flex-wrap">
        <div className="ms-route-title-group flex items-center gap-1.5 flex-[0_0_auto] min-w-0 whitespace-nowrap">
          <Icon aria-hidden="true" className="ms-route-icon w-4 h-4 text-foreground shrink-0" />
          <span className="ms-route-name text-sm font-semibold flex-[0_0_auto] min-w-0 whitespace-nowrap">
            {zone.label || label}
          </span>
        </div>
        <div className="ms-route-actions flex items-center gap-0 ml-auto shrink-0">
          {onMove ? (
            <SkyTooltip>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Move ${label}`}
                title="Move zone"
                onClick={onMove}
              >
                <ArrowsOutCardinalIcon aria-hidden="true" />
              </Button>
            </SkyTooltip>
          ) : null}
          {inclusion && onEdit ? (
            <SkyTooltip>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Edit ${zone.label || label}`}
                title="Edit zone"
                onClick={onEdit}
              >
                <PencilSimpleIcon aria-hidden="true" />
              </Button>
            </SkyTooltip>
          ) : null}
          <SkyTooltip>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${zone.label || label}`}
              title="Delete zone"
              onClick={onDelete}
            >
              <TrashIcon aria-hidden="true" />
            </Button>
          </SkyTooltip>
        </div>
      </div>
      <div className="text-sm text-muted-foreground px-3 pb-3">
        {inclusion
          ? `Draw routes and scan areas inside this box. Drag its green height/base handle when placed to adjust the ${zone.heightM ?? 15} m height.`
          : "Overflight allowed; landing is blocked inside this boundary."}
      </div>
    </section>
  );
}
