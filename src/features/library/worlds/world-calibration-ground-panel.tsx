import { CrosshairIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { Toolbar, ToolbarButton } from "skytrack-ui/toolbar";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { InspectorGroup, RangeField } from "./world-calibration-inspector-controls";

export function WorldCalibrationGroundPanel({
  params,
  candidates,
  detecting,
  detectError,
  transformMode,
  onChange,
  onDetect,
  onSelectCandidate,
  onTransformModeChange,
}: WorldCalibrationInspectorProps) {
  return (
    <div className="flex flex-col gap-5">
      <InspectorGroup title="Interaction mode">
        <Toolbar aria-label="Ground transform mode" className="w-full">
          <ToolbarButton
            type="button"
            isActivated={transformMode === "translate"}
            onClick={() => onTransformModeChange("translate")}
            className="flex-1"
          >
            Move <kbd className="text-xs text-muted-foreground">W</kbd>
          </ToolbarButton>
          <ToolbarButton
            type="button"
            isActivated={transformMode === "rotate"}
            onClick={() => onTransformModeChange("rotate")}
            className="flex-1"
          >
            Rotate <kbd className="text-xs text-muted-foreground">E</kbd>
          </ToolbarButton>
        </Toolbar>
      </InspectorGroup>
      <InspectorGroup title="Position">
        <RangeField
          label="Z (Elevation)"
          value={params.groundOffsetZ}
          min={-50}
          max={50}
          step={0.01}
          unit="m"
          onChange={(value) => onChange({ ...params, groundOffsetZ: value })}
        />
        <RangeField
          label="X"
          value={params.groundOffsetX ?? 0}
          min={-200}
          max={200}
          step={0.1}
          unit="m"
          onChange={(value) => onChange({ ...params, groundOffsetX: value })}
        />
        <RangeField
          label="Y"
          value={params.groundOffsetY ?? 0}
          min={-200}
          max={200}
          step={0.1}
          unit="m"
          onChange={(value) => onChange({ ...params, groundOffsetY: value })}
        />
      </InspectorGroup>
      <InspectorGroup title="Rotation">
        <RangeField
          label="Roll"
          value={params.groundRollDeg ?? 0}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          onChange={(value) => onChange({ ...params, groundRollDeg: value })}
        />
        <RangeField
          label="Pitch"
          value={params.groundTiltDeg}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          onChange={(value) => onChange({ ...params, groundTiltDeg: value })}
        />
        <RangeField
          label="Yaw"
          value={params.groundYawDeg ?? 0}
          min={0}
          max={360}
          step={0.1}
          unit="°"
          onChange={(value) => onChange({ ...params, groundYawDeg: value })}
        />
      </InspectorGroup>
      <InspectorGroup title="Ground candidates">
        <div className="flex gap-2">
          <Button variant="outline" disabled={detecting} onClick={onDetect}>
            {detecting ? "Detecting…" : "Detect ground"}
          </Button>
          <Button
            variant="outline"
            onClick={() => onChange({ ...params, groundOffsetZ: 0, groundRollDeg: 0, groundTiltDeg: 0 })}
          >
            <CrosshairIcon aria-hidden="true" /> Auto-level to Zero Plane
          </Button>
        </div>
        {detectError ? (
          <Alert variant="warning">
            <AlertDescription>{detectError}</AlertDescription>
          </Alert>
        ) : null}
        {candidates.length ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Ground candidates">
            {candidates.map((candidate) => (
              <li key={candidate.id}>
                <Button
                  className="h-auto w-full justify-between gap-3 whitespace-normal p-3 text-left"
                  variant={candidate.id === params.selectedCandidateId ? "secondary" : "outline"}
                  onClick={() => onSelectCandidate(candidate)}
                >
                  <span className="flex flex-col items-start">
                    <strong>{candidate.label}</strong>
                    <span className="text-xs text-muted-foreground">
                      {candidate.pointCount.toLocaleString()} points
                    </span>
                  </span>
                  <Badge
                    className="rounded-(--radius)"
                    count={candidate.quality}
                    status={
                      candidate.quality === "clean"
                        ? "success"
                        : candidate.quality === "partial"
                          ? "warning"
                          : "default"
                    }
                    variant="subtle"
                    size="sm"
                  />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-sm text-muted-foreground">Detect ground to compare candidate surfaces.</p>
        )}
        <Alert variant="info">
          <AlertDescription>
            Updating ground elevation recalculates surface height for Scale and Spawn.
          </AlertDescription>
        </Alert>
      </InspectorGroup>
    </div>
  );
}
