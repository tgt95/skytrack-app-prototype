import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import type { WorldVec3 } from "@/domain/world-management";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { InspectorGroup, NumericField } from "./world-calibration-inspector-controls";

export function WorldCalibrationSpawnPanel({ params, collision, onChange }: WorldCalibrationInspectorProps) {
  const setSpawn = (axis: keyof WorldVec3, value: number) =>
    onChange({ ...params, spawnM: { ...params.spawnM, [axis]: value } });
  return (
    <div className="flex flex-col gap-0">
      <InspectorGroup title="Default spawn">
        <p className="m-0 text-sm text-muted-foreground">Click on the 3D surface or enter coordinates.</p>
        <div className="grid grid-cols-3 gap-3">
          <NumericField
            label="X"
            value={params.spawnM.x}
            step="0.01"
            unit="m"
            onChange={(value) => setSpawn("x", value)}
          />
          <NumericField
            label="Y"
            value={params.spawnM.y}
            step="0.01"
            unit="m"
            onChange={(value) => setSpawn("y", value)}
          />
          <NumericField
            label="Z"
            value={params.spawnM.z}
            step="0.01"
            unit="m"
            onChange={(value) => setSpawn("z", value)}
          />
        </div>
      </InspectorGroup>
      <InspectorGroup title="Collision status">
        <Alert variant={collision ? "success" : "warning"}>
          <AlertTitle>{collision ? "Supported surface found" : "No collision surface below spawn"}</AlertTitle>
          <AlertDescription>
            {collision
              ? "Spawn point sits on a collision surface."
              : "Click a solid area on the 3D mesh for a safe takeoff surface."}
          </AlertDescription>
        </Alert>
      </InspectorGroup>
    </div>
  );
}
