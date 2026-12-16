import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { InspectorGroup, NumericField, RangeField } from "./world-calibration-inspector-controls";

export function WorldCalibrationLocationPanel({ params, onChange }: WorldCalibrationInspectorProps) {
  const geo = params.geo ?? { lat: 0, lon: 0, altM: 0, northDeg: 0 };
  const setGeo = (key: keyof typeof geo, value: number) => onChange({ ...params, geo: { ...geo, [key]: value } });
  return (
    <div className="flex flex-col gap-5">
      <InspectorGroup title="World origin">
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
        <p className="m-0 text-sm text-muted-foreground">The compass and north sector follow this value.</p>
      </InspectorGroup>
      {!params.geo ? (
        <Alert variant="warning">
          <AlertTitle>Origin not set</AlertTitle>
          <AlertDescription>Set latitude and longitude to place this World in its geographic context.</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
