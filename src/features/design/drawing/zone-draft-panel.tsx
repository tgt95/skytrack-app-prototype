import { useId } from "react";
import { InfoIcon, PolygonIcon, CylinderIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { Button } from "skytrack-ui/button";
import { InspectorField } from "@/features/design/controls/inspector-field";
import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import { AreaIcon, AvoidZoneIcon } from "@/ui/components/icons";
import { distanceFromDisplay, distanceToDisplay, distanceUnit, useMeasurementSystem } from "@/shared/measurement-units";
import { InspectorSubpageFooter, InspectorSubpageLayout } from "@/ui/layout/inspector-subpage-layout";
import SliderField from "@/features/design/controls/slider-field";
import {
  ExclusionZoneFields,
  type ExclusionZonePlacementStatus,
} from "@/features/design/controls/exclusion-zone-fields";
const ZONE_LABELS = {
  area: ["Area", "New area", "area"],
  avoid: ["Exclusion zone", "New exclusion zone", "exclusion zone"],
  inclusion: ["Inclusion zone", "New inclusion zone", "inclusion zone"],
  noLanding: ["No landing zone", "New no landing zone", "no landing zone"],
} as const;

function FootprintShapeField({
  labelId,
  shape,
  pointCount,
  onShapeChange,
}: {
  labelId: string;
  shape: "polygon" | "cylinder";
  pointCount: number;
  onShapeChange: (shape: "polygon" | "cylinder") => void;
}) {
  return (
    <InspectorField label="Footprint shape" labelId={labelId} orientation="vertical" className="gap-1.5">
      <ToggleGroup
        value={[shape]}
        variant="segmented"
        aria-labelledby={labelId}
        className="w-full"
        onValueChange={(values) => {
          const value = values[0];
          if (value === "polygon" || value === "cylinder") onShapeChange(value);
        }}
      >
        <Toggle value="polygon" disabled={pointCount > 0} className="flex-1 gap-1.5">
          <PolygonIcon className="size-4 shrink-0" aria-hidden="true" />
          Polygon
        </Toggle>
        <Toggle value="cylinder" disabled={pointCount > 0} className="flex-1 gap-1.5">
          <CylinderIcon className="size-4 shrink-0" aria-hidden="true" />
          Cylinder
        </Toggle>
      </ToggleGroup>
    </InspectorField>
  );
}

export interface ZoneDraftPanelProps {
  className?: string;
  kind: "area" | "avoid" | "inclusion" | "noLanding";
  shape: "polygon" | "cylinder";
  pointCount: number;
  canCommit: boolean;
  placementStatus?: ExclusionZonePlacementStatus;
  statusMessage?: string | null;
  area: { lineSpacingM: number; orientationDeg: number; paddingM: number };
  avoid: { type: "obstacle" | "privacy"; heightM: number; clearanceM: number };
  onAreaChange: (next: ZoneDraftPanelProps["area"]) => void;
  onAvoidChange: (next: ZoneDraftPanelProps["avoid"]) => void;
  onShapeChange: (shape: ZoneDraftPanelProps["shape"]) => void;
  onCommit: () => void;
  onCancel: () => void;
  /** Optional 3D World surface placement controls (Exclusion polygon in 3D World mode). */
  exclusionPlacement?: {
    mode: "surface" | "offset";
    minimumGapM: number;
    floorAltitudeM?: number;
    status: ExclusionZonePlacementStatus;
    statusMessage?: string | null;
    disabled?: boolean;
    onModeChange: (mode: "surface" | "offset") => void;
    onMinimumGapChange: (meters: number) => void;
    onFloorAltitudeChange?: (meters: number) => void;
  };
}

export function ZoneDraftPanel({
  className,
  kind,
  shape,
  pointCount,
  canCommit,
  placementStatus,
  statusMessage,
  area,
  avoid,
  onAreaChange,
  onAvoidChange,
  onShapeChange,
  onCommit,
  onCancel,
  exclusionPlacement,
}: ZoneDraftPanelProps) {
  const unitSystem = useMeasurementSystem(),
    fieldId = useId();
  const footprintShapeLabelId = `${fieldId}-footprint-shape`;
  const effectiveStatus = placementStatus ?? exclusionPlacement?.status ?? "idle";
  const placementMessage = statusMessage ?? exclusionPlacement?.statusMessage;
  const idlePlacementMessage = (() => {
    if (kind === "area") {
      if (shape === "cylinder") {
        return pointCount === 0
          ? "Click the scene to place center, then move and click check to set radius."
          : "Move the pointer to set the radius, then click check to add.";
      }
      if (pointCount === 0) return "Click the scene to place at least 3 boundary points.";
      if (pointCount === 1) return "1 point placed — add at least 2 more boundary points.";
      if (pointCount === 2) return "2 points placed — add at least 1 more boundary point.";
      return canCommit
        ? "Area boundary ready — click Add to save."
        : `${pointCount} points placed — click point 1 to close.`;
    }
    if (kind === "avoid" || kind === "inclusion") {
      const prefix = kind === "inclusion" ? "Drone stays inside this box. " : "";
      if (shape === "cylinder") {
        return pointCount === 0
          ? exclusionPlacement?.mode === "surface"
            ? `${prefix}Click on the 3D World surface to place center, then move and click check to set radius.`
            : `${prefix}Click the scene to place center, then move and click check to set radius.`
          : "Move the pointer to set the radius, then click check or Add to save.";
      }
      if (pointCount === 0) {
        return kind === "inclusion"
          ? exclusionPlacement?.mode === "surface"
            ? "Drone stays inside this box. Click on the 3D World surface to place boundary points (min 3)."
            : "Drone stays inside this box. Click the scene to place at least 3 boundary points."
          : exclusionPlacement?.mode === "surface"
            ? "Click on the 3D World surface to place boundary points (min 3)."
            : "Click the scene to place at least 3 boundary points.";
      }
      if (pointCount === 1) return "1 point placed — add at least 2 more boundary points.";
      if (pointCount === 2) return "2 points placed — add at least 1 more boundary point.";
      return canCommit
        ? `${kind === "inclusion" ? "Inclusion" : "Exclusion"} boundary ready — click Add to save.`
        : `${pointCount} points placed — click point 1 to close.`;
    }
    if (shape === "cylinder") {
      return pointCount === 0
        ? "Landing and Take-off are blocked inside this zone. Click the scene to place center, then move and click check to set radius."
        : "Move the pointer to set the radius, then click check to add.";
    }
    if (pointCount === 0)
      return "Landing and Take-off are blocked inside this zone. Click on the 3D surface to mark boundary points (min 3).";
    if (pointCount === 1) return "1 point placed — add at least 2 more boundary points.";
    if (pointCount === 2) return "2 points placed — add at least 1 more boundary point.";
    return canCommit
      ? "No landing boundary ready — click Add to save."
      : `${pointCount} points placed — click point 1 to close.`;
  })();
  const alertVariant =
    effectiveStatus === "loading" || effectiveStatus === "resolving"
      ? "info"
      : effectiveStatus === "stale"
        ? "warning"
        : effectiveStatus === "error" || effectiveStatus === "collision"
          ? "destructive"
          : "default";
  const alertRole =
    effectiveStatus === "stale" || effectiveStatus === "error" || effectiveStatus === "collision" ? "alert" : "status";
  const alertMessage = effectiveStatus === "idle" ? idlePlacementMessage : (placementMessage ?? idlePlacementMessage);
  const ZoneIcon = kind === "area" ? AreaIcon : AvoidZoneIcon;
  return (
    <InspectorSubpageLayout
      className={className}
      aria-label={`${ZONE_LABELS[kind][0]} drawing settings`}
      data-testid="ms-zone-draft-panel"
      title={
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold">
          <ZoneIcon aria-hidden="true" className="ms-route-icon w-4 h-4 text-foreground shrink-0" />
          {ZONE_LABELS[kind][1]}
        </h2>
      }
      onCancel={onCancel}
      footer={
        <InspectorSubpageFooter>
          <Button size="default" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="default" variant="default" onClick={onCommit} disabled={!canCommit}>
            Add
          </Button>
        </InspectorSubpageFooter>
      }
    >
      {kind === "area" ? (
        <>
          <FootprintShapeField
            labelId={footprintShapeLabelId}
            shape={shape}
            pointCount={pointCount}
            onShapeChange={onShapeChange}
          />
          <SliderField
            label="Line spacing"
            value={distanceToDisplay(area.lineSpacingM, unitSystem)}
            min={distanceToDisplay(0.25, unitSystem)}
            max={distanceToDisplay(20, unitSystem)}
            step={unitSystem === "imperial" ? 0.5 : 0.25}
            unit={distanceUnit(unitSystem)}
            onChange={(value) => onAreaChange({ ...area, lineSpacingM: distanceFromDisplay(value, unitSystem) })}
          />
          <SliderField
            label="Orientation"
            value={area.orientationDeg}
            min={-180}
            max={180}
            step={1}
            unit="°"
            onChange={(orientationDeg) => onAreaChange({ ...area, orientationDeg })}
          />
          <SliderField
            label="Scan padding"
            value={distanceToDisplay(area.paddingM, unitSystem)}
            min={distanceToDisplay(0, unitSystem)}
            max={distanceToDisplay(20, unitSystem)}
            step={unitSystem === "imperial" ? 1 : 0.5}
            unit={distanceUnit(unitSystem)}
            onChange={(value) => onAreaChange({ ...area, paddingM: distanceFromDisplay(value, unitSystem) })}
          />
        </>
      ) : kind === "avoid" ? (
        <>
          <FootprintShapeField
            labelId={footprintShapeLabelId}
            shape={shape}
            pointCount={pointCount}
            onShapeChange={onShapeChange}
          />
          <ExclusionZoneFields
            typeControl="tabs"
            typeLabel="Exclusion type"
            showPlacement={Boolean(exclusionPlacement)}
            placementMode={exclusionPlacement?.mode ?? "surface"}
            minimumGapM={exclusionPlacement?.minimumGapM ?? 2}
            floorAltitudeM={exclusionPlacement?.floorAltitudeM}
            placementDisabled={exclusionPlacement?.disabled}
            onPlacementModeChange={exclusionPlacement?.onModeChange}
            onMinimumGapChange={exclusionPlacement?.onMinimumGapChange}
            onFloorAltitudeChange={exclusionPlacement?.onFloorAltitudeChange}
            type={avoid.type}
            heightM={avoid.heightM}
            clearanceM={avoid.clearanceM}
            onTypeChange={(type) => onAvoidChange({ ...avoid, type })}
            onHeightChange={(heightM) => onAvoidChange({ ...avoid, heightM })}
            onClearanceChange={(clearanceM) => onAvoidChange({ ...avoid, clearanceM })}
          />
        </>
      ) : kind === "inclusion" ? (
        <>
          <FootprintShapeField
            labelId={footprintShapeLabelId}
            shape={shape}
            pointCount={pointCount}
            onShapeChange={onShapeChange}
          />
          <ExclusionZoneFields
            showType={false}
            showClearance={false}
            showPlacement={Boolean(exclusionPlacement)}
            placementMode={exclusionPlacement?.mode ?? "surface"}
            minimumGapM={exclusionPlacement?.minimumGapM ?? 2}
            floorAltitudeM={exclusionPlacement?.floorAltitudeM}
            placementDisabled={exclusionPlacement?.disabled}
            onPlacementModeChange={exclusionPlacement?.onModeChange}
            onMinimumGapChange={exclusionPlacement?.onMinimumGapChange}
            onFloorAltitudeChange={exclusionPlacement?.onFloorAltitudeChange}
            type={avoid.type}
            heightM={avoid.heightM}
            clearanceM={avoid.clearanceM}
            onTypeChange={(type) => onAvoidChange({ ...avoid, type })}
            onHeightChange={(heightM) => onAvoidChange({ ...avoid, heightM })}
            onClearanceChange={(clearanceM) => onAvoidChange({ ...avoid, clearanceM })}
          />
        </>
      ) : kind === "noLanding" ? (
        <>
          <FootprintShapeField
            labelId={footprintShapeLabelId}
            shape={shape}
            pointCount={pointCount}
            onShapeChange={onShapeChange}
          />
        </>
      ) : (
        <p className="m-0 text-sm text-muted-foreground leading-[1.5]">
          {kind === "inclusion"
            ? "The drone must stay inside this boundary for the full mission."
            : "The drone may fly over this boundary, but cannot land inside it."}{" "}
          {pointCount} point{pointCount === 1 ? "" : "s"} placed. Close and commit the polygon when it is valid.
        </p>
      )}
      <Alert
        variant={alertVariant}
        role={alertRole}
        aria-live={alertRole === "alert" ? "assertive" : effectiveStatus === "idle" ? undefined : "polite"}
        data-testid={kind === "area" ? undefined : "ms-exclusion-placement-status"}
      >
        {effectiveStatus === "idle" ? <InfoIcon className="size-4 shrink-0 mt-0.5" aria-hidden="true" /> : null}
        <AlertDescription>{alertMessage}</AlertDescription>
      </Alert>
    </InspectorSubpageLayout>
  );
}
