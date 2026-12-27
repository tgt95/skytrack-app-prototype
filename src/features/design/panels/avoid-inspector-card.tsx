import { ArrowsOutCardinalIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { ExclusionIcon } from "@/ui/components/custom-icons";
import type { AvoidZone } from "@/domain/mission-model";
import { formatDistance, useMeasurementSystem } from "@/shared/measurement-units";

export interface AvoidInspectorCardProps {
  zone: AvoidZone;
  onEdit: () => void;
  onDelete: () => void;
  onMove?: () => void;
}

export default function AvoidInspectorCard({ zone, onEdit, onDelete, onMove }: AvoidInspectorCardProps) {
  const unitSystem = useMeasurementSystem();
  return (
    <section
      className="ms-card border border-border rounded-(--radius) bg-background gap-3 ms-object-block p-0"
      aria-label={zone.label}
    >
      <div className="ms-route-head flex gap-1 flex-row items-center min-w-0 p-3 max-sm:flex-wrap">
        <div className="ms-route-title-group flex items-center gap-1.5 flex-[0_0_auto] min-w-0 whitespace-nowrap">
          <ExclusionIcon aria-hidden="true" className="ms-route-icon w-4 h-4 text-foreground shrink-0" />
          <span className="ms-route-name text-sm font-semibold flex-[0_0_auto] min-w-0 whitespace-nowrap">
            {zone.label}
          </span>
        </div>
        <span className="ms-route-stats text-xs text-muted-foreground block flex-[1_1_0] ml-auto min-w-0 overflow-hidden text-right text-ellipsis whitespace-nowrap max-sm:ml-0 max-sm:text-left">
          <Badge count={zone.type === "privacy" ? "People / Privacy" : "Obstacle"} variant="subtle" />
        </span>
        <div className="ms-route-actions flex items-center gap-0 ml-auto shrink-0">
          {onMove ? (
            <SkyTooltip>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Move ${zone.label}`}
                title="Move zone"
                onClick={onMove}
              >
                <ArrowsOutCardinalIcon aria-hidden="true" />
              </Button>
            </SkyTooltip>
          ) : null}
          <SkyTooltip>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${zone.label}`}
              title="Edit zone"
              onClick={onEdit}
            >
              <PencilSimpleIcon aria-hidden="true" />
            </Button>
          </SkyTooltip>
          <SkyTooltip>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${zone.label}`}
              title="Delete zone"
              onClick={onDelete}
            >
              <TrashIcon aria-hidden="true" />
            </Button>
          </SkyTooltip>
        </div>
      </div>
      <div className="text-sm text-muted-foreground px-3 pb-3">
        Height {formatDistance(zone.heightM ?? 15, unitSystem)} · Clearance{" "}
        {formatDistance(zone.clearanceM ?? 2, unitSystem)}
        {/* {zone.placement ? (
          <div className="mt-1.5 flex items-center gap-1.5">
            <Badge
              count={
                !zone.placement.resolved
                  ? "Unresolved placement"
                  : zone.placement.mode === "offset"
                    ? "Set base altitude"
                    : "Attach to surface"
              }
              variant="subtle"
            />
          </div>
        ) : null} */}
      </div>
    </section>
  );
}
