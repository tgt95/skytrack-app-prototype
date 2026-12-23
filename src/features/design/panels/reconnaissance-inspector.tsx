import { CaretRightIcon, InfoIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "skytrack-ui/collapsible";
import { DataList, DataListItem, DataListLabel, DataListValue } from "skytrack-ui/data-list";
import {
  getEffectiveGimbalAnglesByAction,
  resolveReconCameraSpec,
  type ReconCameraProfile,
  type ReconFlightSettings,
  type StudioMission,
  type Waypoint,
  getMockReconGsdCmPerPx,
} from "@/domain/mission-model";
import { resolveDroneCameraProfile } from "@/shared/drone-camera";
import {
  distanceToDisplay,
  distanceUnit,
  formatMeasurementText,
  formatResolution,
  useMeasurementSystem,
} from "@/shared/measurement-units";
import { ReconnaissanceSettingsForm } from "./reconnaissance-settings-form";
import { InspectorSubpageFooter, InspectorSubpageLayout } from "@/ui/layout/inspector-subpage-layout";

type ReconTarget = { kind: "route" | "area"; id: string };

export function ReconSettingsPage({
  codeView,
  target,
  value,
  cameraProfile,
  onChange,
  onBack: _onBack,
  onCancel,
  onSave,
}: {
  codeView: boolean;
  target: ReconTarget;
  value: ReconFlightSettings;
  cameraProfile?: ReconCameraProfile;
  onChange: (settings: ReconFlightSettings) => void;
  onBack: () => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <InspectorSubpageLayout
      className={codeView ? "ms-inspector-code" : ""}
      aria-label="Reconnaissance flight settings"
      data-testid="ms-design-panel"
      title={target.kind === "area" ? "Area reconnaissance settings" : "Route reconnaissance settings"}
      onCancel={onCancel}
      footer={
        <InspectorSubpageFooter>
          <Button size="default" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="default" variant="default" onClick={onSave}>
            Save settings
          </Button>
        </InspectorSubpageFooter>
      }
    >
      <p className="ms-hint m-0 text-sm text-muted-foreground leading-[1.5]">
        Configure capture settings for this mission.
      </p>
      <ReconnaissanceSettingsForm
        value={value}
        cameraProfile={cameraProfile}
        onChange={onChange}
        showFlightPattern={target.kind === "area"}
        altitudeReference={target.kind === "area" ? "AGL" : undefined}
      />
    </InspectorSubpageLayout>
  );
}

export function ReconCaptureSummary({
  mission,
  waypoints,
  settings,
  pathLength,
  altitudeAgl = false,
  cameraProfile,
}: {
  mission: StudioMission;
  waypoints: Waypoint[];
  settings: ReconFlightSettings;
  pathLength: number;
  altitudeAgl?: boolean;
  cameraProfile?: ReconCameraProfile;
}) {
  const unitSystem = useMeasurementSystem();
  const captureCount = waypoints.reduce(
    (sum, waypoint) => sum + waypoint.actions.filter((action) => action.kind === "photo").length,
    0,
  );
  const minutes = Math.max(0, (pathLength / Math.max(0.5, settings.flightSpeedMS) + captureCount) / 60);
  const resolvedCamera = resolveReconCameraSpec(
    cameraProfile ?? resolveDroneCameraProfile(mission.droneId, mission.vehicle),
  );
  const batteryPct = Math.min(99, Math.round((minutes / 27) * 100));
  const gsd = getMockReconGsdCmPerPx(settings.altitudeM, resolvedCamera);
  const gimbalAnglesByAction = getEffectiveGimbalAnglesByAction(mission);
  const pitches = Array.from(
    new Set(
      waypoints.flatMap((waypoint) =>
        waypoint.actions
          .filter((action) => action.kind === "photo")
          .map((action) => gimbalAnglesByAction.get(action.id)?.pitch ?? settings.gimbalPitchDeg),
      ),
    ),
  );
  const pitchSummary = pitches.length > 1 ? "Mixed" : `${(pitches[0] ?? settings.gimbalPitchDeg).toFixed(0)}°`;
  const formatCameraMm = (num: number) => Number(num.toFixed(2));
  const estimateNote = formatMeasurementText(
    `* Payload (${formatCameraMm(resolvedCamera.sensorWidthMm)} mm sensor, ${formatCameraMm(resolvedCamera.focalLengthMm)} mm focal length, ${Math.round(resolvedCamera.resolutionWidthPx)} px) and fixed 27-minute battery. This segment estimate excludes Home launch, transfers, and return; Preview includes the full route at planned mission speed.${altitudeAgl ? " Area AGL uses flat z=0; terrain is omitted." : ""} Planning estimates only.`,
    unitSystem,
  );

  return (
    <DataList
      orientation="vertical"
      className="grid grid-cols-2 gap-x-2 gap-y-4 py-3 px-3.5 bg-[color-mix(in_srgb,var(--muted)_25%,transparent)] border-b border-b-border"
      aria-label="Capture summary"
      data-testid="ms-recon-summary"
    >
      <DataListItem>
        <DataListLabel>GSD estimate*</DataListLabel>
        <DataListValue className="tabular-nums whitespace-nowrap">{formatResolution(gsd, unitSystem)}</DataListValue>
      </DataListItem>
      <DataListItem>
        <DataListLabel>{altitudeAgl ? "Altitude AGL" : "Altitude"}</DataListLabel>
        <DataListValue className="tabular-nums whitespace-nowrap">
          {distanceToDisplay(settings.altitudeM, unitSystem)} {distanceUnit(unitSystem)}
        </DataListValue>
      </DataListItem>
      <DataListItem>
        <DataListLabel>Front / Side overlap</DataListLabel>
        <DataListValue className="tabular-nums whitespace-nowrap">
          {settings.frontOverlapPct}% / {settings.sideOverlapPct}%
        </DataListValue>
      </DataListItem>
      <DataListItem>
        <DataListLabel>Gimbal pitch</DataListLabel>
        <DataListValue className="tabular-nums whitespace-nowrap">{pitchSummary}</DataListValue>
      </DataListItem>
      <DataListItem>
        <DataListLabel>Segment estimate</DataListLabel>
        <DataListValue className="tabular-nums whitespace-nowrap">{Math.ceil(minutes)} min</DataListValue>
      </DataListItem>
      <DataListItem>
        <DataListLabel>Battery segment*</DataListLabel>
        <DataListValue className="tabular-nums whitespace-nowrap">Spend {batteryPct}%</DataListValue>
      </DataListItem>
      <Collapsible className="col-span-full w-full min-w-0 text-sm text-muted-foreground">
        <CollapsibleTrigger className="group flex w-fit cursor-pointer items-center gap-1.5 select-none">
          <InfoIcon aria-hidden="true" className="size-3.5" />
          <span>About these estimates</span>
          <CaretRightIcon aria-hidden="true" className="size-3 transition-transform group-data-panel-open:rotate-90" />
        </CollapsibleTrigger>
        <CollapsiblePanel className="pt-1">
          <p className="m-0 leading-[1.4]">{estimateNote}</p>
        </CollapsiblePanel>
      </Collapsible>
    </DataList>
  );
}
