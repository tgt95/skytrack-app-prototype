import { useState } from "react";
import { WarningIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { InspectorGroup, NumericField, RangeField } from "./world-calibration-inspector-controls";
import { WorldOriginMapPicker } from "./world-origin-map-picker";

export function WorldCalibrationLocationPanel({
  params,
  onChange,
  onManualScaleFactorChange,
  appliedBasemapGeo,
  basemapStyle = "basic",
  onApplyBasemap,
}: WorldCalibrationInspectorProps) {
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const geo = params.geo ?? { lat: 0, lon: 0, altM: 0, northDeg: 0 };
  const setGeo = (key: keyof typeof geo, value: number) => onChange({ ...params, geo: { ...geo, [key]: value } });
  const scaled = {
    x: params.bboxM.x * params.scale,
    y: params.bboxM.y * params.scale,
    z: params.bboxM.z * params.scale,
  };
  return (
    <div className="flex flex-col gap-0">
      <InspectorGroup title="World origin">
        <div className="flex flex-col text-sm bg-card-nested">
          <label className="flex cursor-pointer items-center justify-between gap-3 p-4">
            <span className="text-sm font-medium text-foreground">Locate on 2D map</span>
            <Switch
              checked={mapPickerOpen}
              aria-label="Locate on 2D map"
              onCheckedChange={setMapPickerOpen}
              data-testid="world-origin-map-toggle"
            >
              <SwitchThumb />
            </Switch>
          </label>
          {mapPickerOpen ? (
            <WorldOriginMapPicker
              lat={geo.lat}
              lon={geo.lon}
              appliedGeo={appliedBasemapGeo}
              basemapStyle={basemapStyle}
              onSelect={(nextLat, nextLon) => onChange({ ...params, geo: { ...geo, lat: nextLat, lon: nextLon } })}
              onApply={onApplyBasemap}
            />
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <NumericField
            label="Latitude"
            value={geo.lat}
            step="0.000001"
            unit="°"
            onChange={(value) => setGeo("lat", value)}
          />
          <NumericField
            label="Longitude"
            value={geo.lon}
            step="0.000001"
            unit="°"
            onChange={(value) => setGeo("lon", value)}
          />
        </div>
        <NumericField
          label="Altitude"
          value={geo.altM}
          step="0.1"
          unit="m"
          onChange={(value) => setGeo("altM", value)}
        />
      </InspectorGroup>
      <InspectorGroup title="North alignment">
        <RangeField
          label="North offset"
          value={geo.northDeg}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          onChange={(value) => setGeo("northDeg", value)}
        />
        <p className="m-0 text-sm text-muted-foreground">
          Rotates the 3D World around the vertical axis to align true north.
        </p>
      </InspectorGroup>
      <InspectorGroup title="Scale factor">
        <RangeField
          label="Uniform scale"
          value={params.scale}
          min={0.1}
          max={2}
          step={0.001}
          unit="×"
          onChange={onManualScaleFactorChange}
        />
        <p className="m-0 text-xs text-muted-foreground">Applies uniformly across X, Y, and Z to match the 2D map.</p>
        <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
          <span>Scaled bounds</span>
          <strong>
            {scaled.x.toFixed(1)} × {scaled.y.toFixed(1)} × {scaled.z.toFixed(1)} m
          </strong>
        </div>
      </InspectorGroup>
      {!params.geo ? (
        <Alert variant="warning">
          <WarningIcon className="size-5 shrink-0" aria-hidden="true" />
          <div className="grid gap-1">
            <AlertTitle>Origin not set</AlertTitle>
            <AlertDescription>
              Set latitude and longitude to place this World in its geographic context.
            </AlertDescription>
          </div>
        </Alert>
      ) : null}
    </div>
  );
}
