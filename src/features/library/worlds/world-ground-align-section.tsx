import type { GroundAlignMode, GroundAlignmentResult } from "@/domain/world-ground-align";
import type { WorldVec3 } from "@/domain/world-management";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { Button } from "skytrack-ui/button";
import { Switch } from "skytrack-ui/switch";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import { Toggle } from "skytrack-ui/toggle";
import { formatPoint, InspectorGroup } from "./world-calibration-inspector-controls";

export interface WorldGroundAlignSectionProps {
  readOnly?: boolean;
  hasGlb?: boolean;
  groundAlign?: {
    active: boolean;
    mode: GroundAlignMode;
    points: WorldVec3[];
    targetIndex: 0 | 1 | 2;
    flip: boolean;
    alignXAxis: boolean;
    anchorToOrigin: boolean;
    preview: GroundAlignmentResult | null;
    validationReason?: string;
  };
  onGroundAlignToggle?: (active: boolean) => void;
  onGroundAlignModeChange?: (mode: GroundAlignMode) => void;
  onGroundAlignRepick?: (index: 0 | 1 | 2) => void;
  onGroundAlignFlipChange?: (flip: boolean) => void;
  onGroundAlignXAxisChange?: (alignXAxis: boolean) => void;
  onGroundAlignOriginChange?: (anchorToOrigin: boolean) => void;
  onGroundAlignApply?: () => void;
  onGroundAlignResetPoints?: () => void;
}

const modes: { value: GroundAlignMode; label: string; testId: string }[] = [
  { value: "plane", label: "Plane (3 pts)", testId: "world-ground-mode-plane" },
  { value: "vertical", label: "Vertical (2 pts)", testId: "world-ground-mode-vertical" },
  { value: "height", label: "Height (1 pt)", testId: "world-ground-mode-height" },
];

export function WorldGroundAlignSection(props: WorldGroundAlignSectionProps) {
  const { readOnly = false, hasGlb = true, groundAlign } = props;
  const mode = groundAlign?.mode ?? "plane";
  const labels =
    mode === "height"
      ? ["Point 1"]
      : mode === "vertical"
        ? ["Bottom", "Top"]
        : ["Point 1 (anchor)", "Point 2", "Point 3"];
  const disabled = readOnly || !hasGlb;
  return (
    <InspectorGroup title="Align to grid">
      <ToggleGroup
        variant="segmented"
        value={[mode]}
        onValueChange={(values) => {
          const selected = values[0] as GroundAlignMode | undefined;
          if (selected) props.onGroundAlignModeChange?.(selected);
        }}
        aria-label="Alignment mode"
      >
        {modes.map((item) => (
          <Toggle key={item.value} value={item.value} data-testid={item.testId} disabled={disabled}>
            {item.label}
          </Toggle>
        ))}
      </ToggleGroup>
      <p className="m-0 text-sm text-muted-foreground">
        {mode === "plane"
          ? "Pick 3 spread-out ground points; Point 1 sets Z = 0."
          : mode === "vertical"
            ? "Pick bottom then top of a vertical edge to align +Z."
            : "Pick 1 ground point to set Z = 0 without rotating."}
      </p>
      <div className="overflow-hidden rounded-(--radius) border border-border bg-card">
        {labels.map((label, index) => (
          <div
            key={label}
            className="flex min-w-0 items-center justify-between gap-3 border-b border-border px-3.5 py-2.5 last:border-b-0"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span
                className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-medium ${groundAlign?.targetIndex === index && groundAlign.active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="m-0 text-sm font-medium">{label}</p>
                <p className="m-0 truncate text-sm text-muted-foreground mt-0.5">
                  {groundAlign?.points[index]
                    ? formatPoint(groundAlign.points[index]!)
                    : groundAlign?.targetIndex === index && groundAlign.active
                      ? "Click model to place"
                      : "Not selected"}
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => props.onGroundAlignRepick?.(index as 0 | 1 | 2)}
            >
              {groundAlign?.points[index] ? "Re-pick" : "Pick"}
            </Button>
          </div>
        ))}
      </div>
      {groundAlign?.validationReason && (
        <Alert variant="warning">
          <AlertDescription>{groundAlign.validationReason}</AlertDescription>
        </Alert>
      )}
      {groundAlign?.preview?.steepWarning && (
        <Alert variant="warning">
          <AlertDescription>Tilting over 10° on a georeferenced World may skew vertical features.</AlertDescription>
        </Alert>
      )}
      {(Boolean(groundAlign?.points.length) || groundAlign?.active) && (
        <div className="flex flex-col gap-3">
          <label className="flex items-center justify-between gap-3 text-sm">
            Move Point 1 to grid origin
            <Switch
              checked={groundAlign?.anchorToOrigin ?? false}
              disabled={disabled}
              onCheckedChange={props.onGroundAlignOriginChange}
            />
          </label>
          {mode === "plane" && (
            <label className="flex items-center justify-between gap-3 text-sm">
              Use Point 1→2 as X axis
              <Switch
                checked={groundAlign?.alignXAxis ?? false}
                disabled={disabled}
                onCheckedChange={props.onGroundAlignXAxisChange}
              />
            </label>
          )}
          {groundAlign?.preview && (
            <p className="m-0 text-xs text-muted-foreground">
              Tilt {groundAlign.preview.tiltChangeDeg.toFixed(1)}° · Z {groundAlign.preview.zShiftM >= 0 ? "+" : ""}
              {groundAlign.preview.zShiftM.toFixed(2)} m
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {(Boolean(groundAlign?.points.length) || groundAlign?.active) && (mode === "plane" || mode === "vertical") && (
          <Button
            size="sm"
            variant={groundAlign?.flip ? "secondary" : "outline"}
            disabled={disabled}
            onClick={() => props.onGroundAlignFlipChange?.(!groundAlign?.flip)}
          >
            Flip
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={disabled} onClick={props.onGroundAlignResetPoints}>
          Clear
        </Button>
        <Button
          size="sm"
          disabled={readOnly || !groundAlign?.preview || Boolean(groundAlign.validationReason)}
          data-testid="world-ground-align-apply"
          onClick={props.onGroundAlignApply}
        >
          Apply alignment
        </Button>
      </div>
    </InspectorGroup>
  );
}
