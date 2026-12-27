import { useEffect, useState } from "react";
import { CheckCircleIcon, WarningCircleIcon, WarningIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { FieldControl, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Switch } from "skytrack-ui/switch";
import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import {
  computeScaleFromTwoPoints,
  applyUniformScaleToBbox,
  type WorldGroundCandidate,
  type WorldRevisionParams,
  type WorldVec3,
} from "@/domain/world-management";

export type EditStep = "ground" | "spawn" | "scale" | "location" | "preview";
type Change = (params: WorldRevisionParams) => void;

export function WorldEditPanels({
  step,
  params,
  candidates,
  detecting,
  detectError,
  onChange,
  onStep,
  onDetect,
  onSelectCandidate,
  collision,
  scalePoints,
  onClearPoints,
}: {
  step: EditStep;
  params: WorldRevisionParams;
  candidates: WorldGroundCandidate[];
  detecting: boolean;
  detectError: string;
  onChange: Change;
  onStep: (step: EditStep) => void;
  onDetect: () => void;
  onSelectCandidate: (candidate: WorldGroundCandidate) => void;
  collision: boolean;
  scalePoints: WorldVec3[];
  onClearPoints: () => void;
}) {
  const pointA = scalePoints[0];
  const pointB = scalePoints[1];
  const [scaleMode, setScaleMode] = useState<"two" | "factor">("factor");
  const [factorDraft, setFactorDraft] = useState(String(params.scale));
  const [factorError, setFactorError] = useState("");
  const [realDistance, setRealDistance] = useState(1);
  useEffect(() => {
    setFactorDraft(String(params.scale));
    setFactorError("");
  }, [params.scale]);
  const set = (key: keyof WorldRevisionParams, value: unknown) =>
    onChange({ ...params, [key]: value } as WorldRevisionParams);
  const setSpawn = (key: keyof WorldVec3, value: number) =>
    onChange({ ...params, spawnM: { ...params.spawnM, [key]: value } });
  const geo = params.geo ?? { lat: 0, lon: 0, altM: 0, northDeg: 0 };
  const field = (label: string, value: number, change: (value: number) => void, inputStep = "any") => (
    <FieldRoot key={label}>
      <FieldLabel>{label}</FieldLabel>
      <FieldControl
        type="number"
        step={inputStep}
        value={value}
        onChange={(event) => change(Number(event.target.value))}
      />
    </FieldRoot>
  );
  const scaleTo = (factor: number) => {
    const safeFactor = Math.max(0.000001, factor);
    onChange({ ...params, scale: safeFactor });
  };
  const applyFactorDraft = () => {
    const factor = Number(factorDraft);
    if (!Number.isFinite(factor) || factor <= 0) {
      setFactorError("Enter a scale factor greater than zero.");
      return;
    }
    setFactorError("");
    scaleTo(factor);
  };
  const scaledBbox = applyUniformScaleToBbox(params.bboxM, params.scale);

  return (
    <section className="flex flex-col gap-4 rounded-(--radius) border border-border bg-card p-4">
      <h2 className="h5 m-0">
        {
          {
            ground: "Ground and Z-up",
            spawn: "Default spawn",
            scale: "Scale",
            location: "Location",
            preview: "Preview",
          }[step]
        }
      </h2>
      {step === "ground" ? (
        <>
          <p className="text-sm text-muted-foreground">Align the floor plane and set its height in the Z-up frame.</p>
          <Button variant="outline" disabled={detecting} onClick={onDetect}>
            {detecting ? "Detecting ground…" : "Detect ground"}
          </Button>
          {detectError ? (
            <Alert>
              <AlertDescription>{detectError}</AlertDescription>
            </Alert>
          ) : null}
          {candidates.length ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Ground candidates">
              {candidates.map((candidate) => {
                const selected = candidate.id === params.selectedCandidateId;
                return (
                  <li key={candidate.id}>
                    <Button
                      className="h-auto w-full justify-between gap-3 whitespace-normal p-3 text-left"
                      variant={selected ? "secondary" : "outline"}
                      onClick={() => onSelectCandidate(candidate)}
                    >
                      <span className="flex min-w-0 items-start gap-2">
                        <span
                          aria-label={`${candidate.quality} quality`}
                          className={`mt-1.5 size-2 shrink-0 rounded-full ${qualityClass(candidate.quality)}`}
                        />
                        <span className="flex flex-col items-start">
                          <strong>{candidate.label}</strong>
                          <span className="text-xs text-muted-foreground">
                            {candidate.pointCount.toLocaleString()} points · {candidate.quality}
                          </span>
                        </span>
                      </span>
                      {selected ? (
                        <Badge className="rounded-(--radius)" count="Floor" status="success" size="sm" />
                      ) : null}
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            {field("Ground tilt (°)", params.groundTiltDeg, (value) => set("groundTiltDeg", value))}
            {field("Ground height (m)", params.groundOffsetZ, (value) => set("groundOffsetZ", value))}
          </div>
          <Button
            variant="outline"
            onClick={() => {
              const selected = candidates.find((candidate) => candidate.id === params.selectedCandidateId);
              set("groundOffsetZ", selected ? -selected.offsetZ * params.scale : 0);
            }}
          >
            Set to Z = 0
          </Button>
          <Button onClick={() => onStep("spawn")}>Next: Spawn</Button>
        </>
      ) : null}
      {step === "spawn" ? (
        <>
          <p className="text-sm text-muted-foreground">Click the viewport or enter the default spawn coordinates.</p>
          <div className="grid grid-cols-3 gap-2">
            {field("X (m)", params.spawnM.x, (value) => setSpawn("x", value))}
            {field("Y (m)", params.spawnM.y, (value) => setSpawn("y", value))}
            {field("Z (m)", params.spawnM.z, (value) => setSpawn("z", value))}
          </div>
          <Alert variant={params.spawnHasCollision ? "success" : "destructive"}>
            {params.spawnHasCollision ? (
              <CheckCircleIcon className="size-5 shrink-0" aria-hidden="true" />
            ) : (
              <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
            )}
            <div className="grid gap-1">
              <AlertTitle>{params.spawnHasCollision ? "Collision surface found" : "No collision surface"}</AlertTitle>
              <AlertDescription>
                {params.spawnHasCollision
                  ? "Spawn is above a detected surface."
                  : "Move the spawn marker onto the World surface."}
              </AlertDescription>
            </div>
          </Alert>
          <Button onClick={() => onStep("scale")}>Next: Scale</Button>
        </>
      ) : null}
      {step === "scale" ? (
        <>
          <ToggleGroup
            variant="segmented"
            value={[scaleMode]}
            aria-label="Scale method"
            className="w-full"
            onValueChange={(values) => {
              const value = values[0];
              if (value === "two" || value === "factor") setScaleMode(value);
            }}
          >
            <Toggle value="two" className="flex-1">
              Two points
            </Toggle>
            <Toggle value="factor" className="flex-1">
              Factor
            </Toggle>
          </ToggleGroup>
          {scaleMode === "two" ? (
            <>
              <p className="text-sm text-muted-foreground">Select Point A and Point B in the viewport.</p>
              <p>Point A: {pointA ? pointLabel(pointA) : "Not selected"}</p>
              <p>Point B: {pointB ? pointLabel(pointB) : "Not selected"}</p>
              {field("Real distance (m)", realDistance, setRealDistance)}
              <Button variant="outline" onClick={onClearPoints}>
                Repick points
              </Button>
              {scalePoints.length === 2 && pointA && pointB ? (
                <Button
                  onClick={() => {
                    const measured = computeScaleFromTwoPoints(pointA, pointB, realDistance);
                    scaleTo(params.scale * measured.factor);
                  }}
                >
                  Apply scale
                </Button>
              ) : null}
            </>
          ) : (
            <>
              <FieldRoot>
                <FieldLabel>Uniform scale factor</FieldLabel>
                <FieldControl
                  type="number"
                  step="any"
                  value={factorDraft}
                  aria-invalid={Boolean(factorError)}
                  onChange={(event) => {
                    setFactorDraft(event.target.value);
                    setFactorError("");
                  }}
                  onBlur={applyFactorDraft}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") applyFactorDraft();
                  }}
                />
              </FieldRoot>
              {factorError ? (
                <p className="text-sm text-destructive" role="alert">
                  {factorError}
                </p>
              ) : null}
              <Button variant="outline" onClick={applyFactorDraft}>
                Apply scale
              </Button>
            </>
          )}
          <p>
            Bounding box: {scaledBbox.x} × {scaledBbox.y} × {scaledBbox.z} m
          </p>
          <Button onClick={() => onStep("location")}>Continue to Location</Button>
        </>
      ) : null}
      {step === "location" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            {field("Latitude", geo.lat, (value) => set("geo", { ...geo, lat: value }))}
            {field("Longitude", geo.lon, (value) => set("geo", { ...geo, lon: value }))}
            {field("Altitude (m)", geo.altM, (value) => set("geo", { ...geo, altM: value }))}
            {field("North offset (°)", geo.northDeg, (value) => set("geo", { ...geo, northDeg: value }))}
          </div>
          {!params.geo ? (
            <Alert variant="warning">
              <WarningIcon className="size-5 shrink-0" aria-hidden="true" />
              <div className="grid gap-1">
                <AlertTitle>Origin not set</AlertTitle>
                <AlertDescription>Add the World origin to place it accurately in the scene.</AlertDescription>
              </div>
            </Alert>
          ) : null}
          <Button onClick={() => onStep("preview")}>Continue to Preview</Button>
        </>
      ) : null}
      {step === "preview" ? (
        <>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt>Ground</dt>
            <dd>
              {params.groundOffsetZ} m · {params.groundTiltDeg}°
            </dd>
            <dt>Spawn</dt>
            <dd>
              ({params.spawnM.x}, {params.spawnM.y}, {params.spawnM.z}) m
            </dd>
            <dt>Scale</dt>
            <dd>{params.scale}×</dd>
            <dt>Origin</dt>
            <dd>{params.geo ? `${params.geo.lat}, ${params.geo.lon}` : "Not set"}</dd>
          </dl>
          <label className="flex items-center justify-between gap-3">
            <span>Flat ground collision only</span>
            <Switch
              checked={params.flatGroundCollisionOnly}
              onCheckedChange={(checked) => set("flatGroundCollisionOnly", checked)}
            />
          </label>
          <p className="text-sm">
            {collision ? "Spawn collision verified." : "Spawn collision needs review before saving."}
          </p>
        </>
      ) : null}
    </section>
  );
}

function qualityClass(quality: WorldGroundCandidate["quality"]) {
  if (quality === "clean") return "bg-success";
  if (quality === "partial") return "bg-warning";
  return "bg-destructive";
}

function pointLabel(point?: WorldVec3) {
  return point ? `${point.x.toFixed(2)}, ${point.y.toFixed(2)}, ${point.z.toFixed(2)}` : "Not selected";
}
