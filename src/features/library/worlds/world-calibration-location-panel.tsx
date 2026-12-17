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
  appliedBasemapGeo,
  onApplyBasemap,
}: WorldCalibrationInspectorProps) {
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const geo = params.geo ?? { lat: 0, lon: 0, altM: 0, northDeg: 0 };
  const setGeo = (key: keyof typeof geo, value: number) => onChange({ ...params, geo: { ...geo, [key]: value } });
  return (
    <div className="flex flex-col gap-0">
      <InspectorGroup title="World origin">
        <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
          <span>Locate on 2D map</span>
          <Switch
            checked={mapPickerOpen}
            size="sm"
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
            onSelect={(nextLat, nextLon) => onChange({ ...params, geo: { ...geo, lat: nextLat, lon: nextLon } })}
            onApply={onApplyBasemap}
          />
        ) : null}
        <div className="grid grid-cols-2 gap-4">
          <NumericField
            label="Latitude (°)"
            value={geo.lat}
            step="0.000001"
            onChange={(value) => setGeo("lat", value)}
          />
          <NumericField
            label="Longitude (°)"
            value={geo.lon}
            step="0.000001"
            onChange={(value) => setGeo("lon", value)}
          />
        </div>
        <NumericField label="Altitude (m)" value={geo.altM} step="0.1" onChange={(value) => setGeo("altM", value)} />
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
          Rotates the 3D World around vertical axis to align true north.
        </p>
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
