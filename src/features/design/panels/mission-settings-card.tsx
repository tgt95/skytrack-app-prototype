import { useEffect, useState } from "react";
import { CaretDownIcon, CaretUpIcon, QuestionIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { NumberField, NumberFieldGroup, NumberFieldInput } from "skytrack-ui/number-field";
import {
  Select,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectTrigger,
  SelectValue,
} from "skytrack-ui/select";
import {
  Tooltip,
  TooltipArrow,
  TooltipPopup,
  TooltipPortal,
  TooltipPositioner,
  TooltipProvider,
  TooltipTrigger,
} from "skytrack-ui/tooltip";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { distanceFromDisplay, distanceToDisplay, distanceUnit, useMeasurementSystem } from "@/shared/measurement-units";
import { InspectorField } from "@/features/design/controls/inspector-field";
import {
  SAFETY_OPTIONS,
  safetyModeOf,
  type SafetyMode,
  type StudioMission,
  type ValidationIssue,
} from "@/domain/mission-model";

export interface MissionSettingsCardProps {
  mission: StudioMission;
  open: boolean;
  tooltip: string;
  onOpenChange: (open: boolean) => void;
  onUpdateMission: (next: StudioMission, label?: string) => void;
  onAnnounce: (message: string) => void;
}

export function MissionChecksCard({ issues, hidden = false }: { issues: ValidationIssue[]; hidden?: boolean }) {
  if (hidden) return null;
  const errors = issues.filter((issue) => issue.level === "error");
  const warnings = issues.filter((issue) => issue.level === "warning");
  return (
    <section
      className="ms-card border border-border rounded-(--radius) bg-background p-3 flex flex-col gap-2"
      aria-label="Validation"
    >
      <div className="text-sm font-semibold">Checks</div>
      {issues.length === 0 ? (
        <p
          className="ms-issue m-0 text-sm border border-border rounded-(--radius) py-1.5 px-2 bg-card [&.is-error]:border-destructive [&.is-error]:text-destructive [&.is-warning]:border-border [&.is-warning]:text-muted-foreground [&.is-ok]:border-primary is-ok"
          role="status"
        >
          Valid mission — Simulation is available.
        </p>
      ) : (
        <div className="flex flex-col gap-1.5" data-testid="ms-issue-list">
          {errors.map((issue) => (
            <Alert key={issue.id} variant="default" role="alert">
              {/* <WarningCircleIcon className='size-5 shrink-0' aria-hidden='true' /> */}
              <AlertDescription>{issue.message}</AlertDescription>
            </Alert>
          ))}
          {warnings.map((issue) => (
            <Alert key={issue.id} variant="default" role="status">
              <AlertDescription>{issue.message}</AlertDescription>
            </Alert>
          ))}
        </div>
      )}
    </section>
  );
}

export default function MissionSettingsCard({
  mission,
  open,
  tooltip,
  onOpenChange,
  onUpdateMission,
  onAnnounce,
}: MissionSettingsCardProps) {
  const unitSystem = useMeasurementSystem();
  const takeoffDisplayValue = distanceToDisplay(mission.takeoffAltM, unitSystem);
  const [takeoffDraft, setTakeoffDraft] = useState<number | null>(takeoffDisplayValue);

  useEffect(() => {
    setTakeoffDraft(takeoffDisplayValue);
  }, [takeoffDisplayValue]);

  const commitTakeoffDraft = () => {
    if (takeoffDraft === null || !Number.isFinite(takeoffDraft) || takeoffDraft < 0) {
      setTakeoffDraft(takeoffDisplayValue);
      return;
    }
    if (takeoffDraft === takeoffDisplayValue) return;

    const next = distanceFromDisplay(takeoffDraft, unitSystem);
    if (!Number.isFinite(next) || next < 0) {
      setTakeoffDraft(takeoffDisplayValue);
      return;
    }
    if (next === mission.takeoffAltM) return;

    onUpdateMission(
      { ...mission, takeoffAltM: next },
      `Take-off altitude set to ${takeoffDraft.toFixed(2)} ${distanceUnit(unitSystem)}.`,
    );
  };
  return (
    <section
      // className="ms-card  in-[.ms-pane-head]:m-0 in-[.ms-pane-head]:[border:0] in-[.ms-pane-head]:rounded-none in-[.ms-pane-head]:bg-transparent"
      className="flex flex-col gap-3 p-3 border-b border-border"
      aria-label="Mission settings"
    >
      <div className="flex items-center gap-1" data-testid="ms-settings-head">
        <h3 className="h6 m-0">Mission settings</h3>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="About mission settings"
                  size="icon-xs"
                  variant="ghost"
                  onClick={() => onAnnounce(tooltip)}
                />
              }
            >
              <QuestionIcon aria-hidden="true" />
            </TooltipTrigger>
            <TooltipPortal>
              <TooltipPositioner side="bottom" sideOffset={8}>
                <TooltipPopup>
                  <TooltipArrow />
                  {tooltip}
                </TooltipPopup>
              </TooltipPositioner>
            </TooltipPortal>
          </Tooltip>
        </TooltipProvider>
        <span className=" flex-[1_1_auto]" data-testid="ms-settings-spacer" />
        <SkyTooltip>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-expanded={open}
            aria-label={open ? "Collapse mission settings" : "Expand mission settings"}
            data-testid="ms-settings-toggle"
            onClick={() => onOpenChange(!open)}
          >
            {open ? <CaretUpIcon aria-hidden="true" /> : <CaretDownIcon aria-hidden="true" />}
          </Button>
        </SkyTooltip>
      </div>
      {open ? (
        <div className="flex flex-col gap-3">
          <InspectorField label={`Take-off altitude (${distanceUnit(unitSystem)})`} labelId="ms-takeoff-label">
            <NumberField
              value={takeoffDraft}
              onValueChange={setTakeoffDraft}
              min={0}
              step={0.01}
              format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
            >
              <NumberFieldGroup showSteppers={false} className="w-full max-w-50">
                <NumberFieldInput
                  aria-labelledby="ms-takeoff-label"
                  data-testid="ms-takeoff-input"
                  inputMode="decimal"
                  onBlur={commitTakeoffDraft}
                />
              </NumberFieldGroup>
            </NumberField>
          </InspectorField>
          <InspectorField label="Safety options" labelId="ms-safety-label">
            <Select<string>
              items={SAFETY_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              value={safetyModeOf(mission)}
              onValueChange={(value: unknown) => {
                const mode = String(value) as SafetyMode;
                if (mode === safetyModeOf(mission) || (mode !== "obstacle" && mode !== "privacy" && mode !== "off"))
                  return;
                onUpdateMission({ ...mission, safetyMode: mode }, "Safety options updated.");
              }}
            >
              <SelectTrigger
                aria-labelledby="ms-safety-label"
                data-testid="ms-safety-select"
                className="w-full max-w-50"
              >
                <SelectValue />
                <SelectIcon />
              </SelectTrigger>
              <SelectPortal>
                <SelectPositioner side="bottom" align="end" sideOffset={4}>
                  <SelectPopup>
                    <SelectList>
                      {SAFETY_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          <SelectItemIndicator />
                          <SelectItemText>{option.label}</SelectItemText>
                        </SelectItem>
                      ))}
                    </SelectList>
                  </SelectPopup>
                </SelectPositioner>
              </SelectPortal>
            </Select>
          </InspectorField>
        </div>
      ) : null}
    </section>
  );
}
