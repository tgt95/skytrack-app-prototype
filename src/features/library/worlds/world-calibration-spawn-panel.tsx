import { MouseLeftClickIcon } from "@phosphor-icons/react";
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
        <p className="m-0 text-sm text-muted-foreground">Click the terrain or enter the default coordinates.</p>
        <div className="grid grid-cols-3 gap-3">
          <NumericField label="X (m)" value={params.spawnM.x} step="0.01" onChange={(value) => setSpawn("x", value)} />
          <NumericField label="Y (m)" value={params.spawnM.y} step="0.01" onChange={(value) => setSpawn("y", value)} />
          <NumericField label="Z (m)" value={params.spawnM.z} step="0.01" onChange={(value) => setSpawn("z", value)} />
        </div>
      </InspectorGroup>
      <InspectorGroup title="Collision status">
        <Alert variant={collision ? "success" : "warning"}>
          <AlertTitle>{collision ? "Collision surface found" : "No collision surface found"}</AlertTitle>
          <AlertDescription>
            {collision
              ? "The spawn point intersects the World surface."
              : "Pick a point on the World mesh to set a collision-supported spawn."}
          </AlertDescription>
        </Alert>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <MouseLeftClickIcon aria-hidden="true" /> Click the World to move the spawn marker.
        </div>
      </InspectorGroup>
    </div>
  );
}
