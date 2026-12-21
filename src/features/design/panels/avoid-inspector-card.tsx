import { DotsThreeIcon } from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { Menu, MenuItem, MenuPopup, MenuPortal, MenuPositioner, MenuSeparator, MenuTrigger } from "skytrack-ui/menu";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { ExclusionIcon } from "@/ui/components/custom-icons";
import type { AvoidZone } from "@/domain/mission-model";
import { formatDistance, useMeasurementSystem } from "@/shared/measurement-units";

export interface AvoidInspectorCardProps {
  zone: AvoidZone;
  onEdit: () => void;
  onDelete: () => void;
}

export default function AvoidInspectorCard({ zone, onEdit, onDelete }: AvoidInspectorCardProps) {
  const unitSystem = useMeasurementSystem();
  return (
    <section
      className="ms-card border border-border rounded-(--radius) bg-background gap-3 ms-object-block p-0"
      aria-label={zone.label}
    >
      <div className="ms-route-head flex flex-col gap-1 flex-row! items-center min-w-0 p-3 max-sm:flex-wrap">
        <div className="ms-route-title-group flex items-center gap-1.5 flex-[0_0_auto] min-w-0 whitespace-nowrap">
          <ExclusionIcon aria-hidden="true" className="ms-route-icon w-4 h-4 text-foreground shrink-0" />
          <span className="ms-route-name text-sm font-semibold flex-[0_0_auto] min-w-0 whitespace-nowrap">
            {zone.label}
          </span>
        </div>
        <span className="ms-route-stats text-xs text-muted-foreground block flex-[1_1_0] ml-auto min-w-0 overflow-hidden text-right text-ellipsis whitespace-nowrap max-sm:ml-0 max-sm:text-left">
          <Badge
            className="rounded-(--radius)"
            count={zone.type === "privacy" ? "People / Privacy" : "Obstacle"}
            variant="subtle"
            size="sm"
          />
        </span>
        <div className="ms-route-actions flex items-center gap-0 ml-auto shrink-0">
          <Menu>
            <SkyTooltip>
              <MenuTrigger
                aria-label={`More options for ${zone.label}`}
                className="border-0 bg-transparent p-0"
                render={<Button variant="ghost" size="icon-sm" />}
              >
                <DotsThreeIcon aria-hidden="true" />
              </MenuTrigger>
            </SkyTooltip>
            <MenuPortal>
              <MenuPositioner side="bottom" align="end" sideOffset={4}>
                <MenuPopup>
                  <MenuItem onClick={onEdit}>Edit zone</MenuItem>
                  <MenuSeparator />
                  <MenuItem onClick={onDelete}>Delete zone</MenuItem>
                </MenuPopup>
              </MenuPositioner>
            </MenuPortal>
          </Menu>
        </div>
      </div>
      <p className="ms-hint m-0 text-xs text-muted-foreground leading-[1.5] p-3">
        Height {formatDistance(zone.heightM ?? 15, unitSystem)} · Clearance{" "}
        {formatDistance(zone.clearanceM ?? 2, unitSystem)}
      </p>
    </section>
  );
}
