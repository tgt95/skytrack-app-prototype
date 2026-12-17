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
  readOnly = false,
  appliedBasemapGeo,
  basemapStyle = "basic",
  onApplyBasemap,
}: WorldCalibrationInspectorProps) {
  const [mapPickerOpen, setMapPickerOpen] = useState(() => appliedBasemapGeo != null);
  const geo = params.geo ?? { lat: 0, lon: 0, altM: 0, northDeg: 0 };
  const setGeo = (key: keyof typeof geo, value: number) => onChange({ ...params, geo: { ...geo, [key]: value } });
  return (
    <div className="flex flex-col gap-0">
      <InspectorGroup title="World origin">
        <div className="grid grid-cols-2 gap-6">
          <NumericField
            label="Latitude"
            value={geo.lat}
            step="0.000001"
            unit="°"
            disabled={readOnly}
            onChange={(value) => setGeo("lat", value)}
          />
          <NumericField
            label="Longitude"
            value={geo.lon}
            step="0.000001"
            unit="°"
            disabled={readOnly}
            onChange={(value) => setGeo("lon", value)}
          />
        </div>
        <NumericField
          label="Altitude (AMSL)"
          value={geo.altM}
          step="0.1"
          unit="m"
          disabled={readOnly}
          onChange={(value) => setGeo("altM", value)}
        />
        <p className="m-0 text-sm text-muted-foreground hidden">
          Site height above sea level for GPS telemetry. Use Ground for local mesh Z.
        </p>
        <div className="flex flex-col text-sm bg-card-nested hidden">
          <label className="flex cursor-pointer items-center justify-between gap-3 p-4">
            <span className="text-sm font-medium text-foreground">Locate on 2D map</span>
            <Switch
              checked={mapPickerOpen}
              disabled={readOnly}
              aria-label="Locate on 2D map"
              onCheckedChange={(checked) => {
                setMapPickerOpen(checked);
                if (!checked) onApplyBasemap?.(null);
              }}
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
      </InspectorGroup>
      <InspectorGroup title="North alignment">
        <RangeField
          label="North offset"
          value={geo.northDeg}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          disabled={readOnly}
          description="Rotates the 3D World around the vertical axis to align true north."
          onChange={(value) => setGeo("northDeg", value)}
        />
      </InspectorGroup>
    </div>
  );
}
