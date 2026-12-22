// Dormant: no importer as of 2026-12-12; kept for prototype parity. Reconnect or remove in T-633 Phase 3.
import { LabeledTextField } from "@/ui/components/labeled-field";
import { FormSection } from "@/ui/components/form-section";
import type { DroneFirmwareFamily, WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import { NumberField, SelectField, TextField } from "./drone-profile-fields";
import {
  gramsFromDisplay,
  gramsToDisplay,
  millimetersFromDisplay,
  millimetersToDisplay,
  propellerInchesFromDisplay,
  propellerInchesToDisplay,
  smallLengthUnit,
  useMeasurementSystem,
  weightUnit,
} from "@/shared/measurement-units";

const FIRMWARE_FAMILIES: DroneFirmwareFamily[] = ["PX4", "ArduPilot", "DJI", "Other", "Unspecified"];

export function DronePlatformSection({
  profile,
  onPatch,
}: {
  profile: WorkspaceDroneProfile;
  onPatch: (patch: Partial<WorkspaceDroneProfile>) => void;
}) {
  const unitSystem = useMeasurementSystem();
  return (
    <>
      <FormSection
        title="Platform"
        titleId="ms-drone-platform-title"
        description="Leave details blank when they have not been confirmed."
      >
        <LabeledTextField
          label="Drone name"
          value={profile.name}
          onValueChange={(value) => onPatch({ name: value })}
          placeholder="e.g. Mini-Pro"
        />
        <TextField
          label="Primary use case"
          value={profile.missionUseCase}
          onChange={(missionUseCase) => onPatch({ missionUseCase })}
          placeholder="e.g. Mapping, inspection, long endurance"
        />
        <SelectField<DroneFirmwareFamily>
          label="Flight firmware"
          value={profile.firmwareFamily}
          options={FIRMWARE_FAMILIES}
          onChange={(firmwareFamily) => onPatch({ firmwareFamily })}
        />
        <LabeledTextField
          label="Flight controller"
          value={profile.flightControllerModel}
          onValueChange={(value) => onPatch({ flightControllerModel: value })}
          placeholder="Not specified"
        />
        <LabeledTextField
          label="Firmware version"
          value={profile.firmwareVersion}
          onValueChange={(value) => onPatch({ firmwareVersion: value })}
          placeholder="Not specified"
        />
        <LabeledTextField
          className="ms-field flex flex-col gap-1 ms-drone-form-wide col-span-full [@media_(max-width:_45rem)]:col-auto"
          label="Airframe"
          value={profile.airframe}
          onValueChange={(value) => onPatch({ airframe: value })}
          placeholder="Not specified"
        />
        <LabeledTextField
          className="ms-field flex flex-col gap-1 ms-drone-form-wide col-span-full [@media_(max-width:_45rem)]:col-auto"
          label="Reference build note"
          value={profile.referenceBuildNote}
          onValueChange={(value) => onPatch({ referenceBuildNote: value })}
          placeholder="Optional note"
        />
      </FormSection>

      <FormSection
        title="Frame & fit"
        titleId="ms-drone-fit-title"
        description="Record dimensions for reference. The profile does not validate component compatibility."
      >
        <NumberField
          label={`Frame size (${smallLengthUnit(unitSystem)})`}
          value={profile.frameSizeMm === null ? null : millimetersToDisplay(profile.frameSizeMm, unitSystem)}
          unit={smallLengthUnit(unitSystem)}
          onChange={(value) =>
            onPatch({
              frameSizeMm: value === null ? null : millimetersFromDisplay(value, unitSystem),
            })
          }
        />
        <NumberField
          label={`Maximum propeller diameter (${unitSystem === "imperial" ? "in" : "mm"})`}
          value={
            profile.maxPropDiameterIn === null ? null : propellerInchesToDisplay(profile.maxPropDiameterIn, unitSystem)
          }
          unit={unitSystem === "imperial" ? "in" : "mm"}
          onChange={(value) =>
            onPatch({
              maxPropDiameterIn: value === null ? null : propellerInchesFromDisplay(value, unitSystem),
            })
          }
        />
        <TextField
          label="Motor mount pattern"
          value={profile.motorMountPatternMm}
          onChange={(motorMountPatternMm) => onPatch({ motorMountPatternMm })}
          placeholder={`e.g. 12 × 12 ${smallLengthUnit(unitSystem)}`}
        />
        <TextField
          label="Flight controller / stack mount"
          value={profile.stackMountPatternMm}
          onChange={(stackMountPatternMm) => onPatch({ stackMountPatternMm })}
          placeholder={`e.g. 20 × 20 ${smallLengthUnit(unitSystem)}`}
        />
        <NumberField
          label={`Frame weight (${weightUnit(unitSystem)})`}
          value={profile.frameWeightG === null ? null : gramsToDisplay(profile.frameWeightG, unitSystem)}
          unit={weightUnit(unitSystem)}
          onChange={(value) =>
            onPatch({
              frameWeightG: value === null ? null : gramsFromDisplay(value, unitSystem),
            })
          }
        />
      </FormSection>
    </>
  );
}
