import { ArrowCounterClockwiseIcon, DesktopIcon, MoonIcon, SunIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Card } from "skytrack-ui/card";
import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import type { MissionDesignPreferences } from "@/shared/mission-design-preferences";
import type { ThemePreference } from "@/shared/theme-preference";
import {
  distanceFromDisplay,
  distanceToDisplay,
  distanceUnit,
  speedFromDisplay,
  speedToDisplay,
  speedUnit,
} from "@/shared/measurement-units";
import {
  ProfileNumberRow,
  ProfileSelectRow,
  ProfileSwitchRow,
} from "@/features/library/account/profile-settings-controls";

export default function ProfilePreferencesCard({
  preferences,
  themePreference,
  onChange,
  onUpdateThemePreference,
  onResetDefault,
}: {
  preferences: MissionDesignPreferences;
  themePreference: ThemePreference;
  onChange: (next: MissionDesignPreferences) => boolean | void;
  onUpdateThemePreference: (preference: ThemePreference) => boolean | void;
  onResetDefault: () => void;
}) {
  return (
    <Card size="lg" className="min-w-0 gap-5 border-border bg-card" aria-labelledby="ms-profile-preferences">
      <div className="flex items-center justify-between gap-4">
        <h2 id="ms-profile-preferences" className="h3 m-0">
          Preferences
        </h2>
        <Button variant="outline" size="sm" onClick={onResetDefault} data-testid="ms-profile-reset-defaults">
          <ArrowCounterClockwiseIcon aria-hidden="true" className="size-4" /> Reset default
        </Button>
      </div>
      <section className="flex min-w-0 flex-col gap-3" aria-labelledby="ms-profile-map-settings">
        <h3 id="ms-profile-map-settings" className="h4 m-0">
          Map settings
        </h3>
        <div className="overflow-hidden rounded-(--radius) border border-border">
          <ProfileSelectRow
            label="Render quality"
            value={preferences.mapRenderQuality}
            options={[
              { value: "performance", label: "Performance" },
              { value: "balanced", label: "Balanced" },
              { value: "high", label: "High" },
            ]}
            onChange={(mapRenderQuality) => onChange({ ...preferences, mapRenderQuality })}
          />
          <ProfileSelectRow
            label="Wheel direction"
            value={preferences.zoomDirection}
            options={[
              { value: "normal", label: "Normal" },
              { value: "reversed", label: "Reversed" },
            ]}
            onChange={(zoomDirection) => onChange({ ...preferences, zoomDirection })}
          />
          <ProfileSelectRow
            label="Zoom anchor"
            value={preferences.zoomAnchor}
            options={[
              { value: "cursor", label: "Cursor" },
              { value: "center", label: "Map center" },
            ]}
            onChange={(zoomAnchor) => onChange({ ...preferences, zoomAnchor })}
          />
          <ProfileSelectRow
            label="Measurement units"
            value={preferences.unitSystem}
            options={[
              { value: "metric", label: "Metric" },
              { value: "imperial", label: "Imperial" },
            ]}
            onChange={(unitSystem) => onChange({ ...preferences, unitSystem })}
          />
          <ProfileNumberRow
            label="Default target speed"
            unit={speedUnit(preferences.unitSystem)}
            value={speedToDisplay(preferences.targetSpeedMS, preferences.unitSystem)}
            onChange={(value) =>
              onChange({ ...preferences, targetSpeedMS: speedFromDisplay(value, preferences.unitSystem) })
            }
          />
          <ProfileNumberRow
            label="Default take-off altitude"
            unit={distanceUnit(preferences.unitSystem)}
            value={distanceToDisplay(preferences.takeoffAltitudeM, preferences.unitSystem)}
            onChange={(value) =>
              onChange({ ...preferences, takeoffAltitudeM: distanceFromDisplay(value, preferences.unitSystem) })
            }
          />
          <ProfileNumberRow
            label="Default area line spacing"
            unit={distanceUnit(preferences.unitSystem)}
            value={distanceToDisplay(preferences.areaLineSpacingM, preferences.unitSystem)}
            onChange={(value) =>
              onChange({ ...preferences, areaLineSpacingM: distanceFromDisplay(value, preferences.unitSystem) })
            }
          />
          <div className="px-3.5">
            <ProfileSwitchRow
              label="Waypoint labels"
              checked={preferences.showWaypointLabels}
              onChange={(showWaypointLabels) => onChange({ ...preferences, showWaypointLabels })}
            />
            <ProfileSwitchRow
              label="Route distances"
              checked={preferences.showRouteDistances}
              onChange={(showRouteDistances) => onChange({ ...preferences, showRouteDistances })}
            />
            <ProfileSwitchRow
              label="Area scan lanes"
              checked={preferences.showAreaScanLanes}
              onChange={(showAreaScanLanes) => onChange({ ...preferences, showAreaScanLanes })}
              last
            />
          </div>
        </div>
      </section>
      <section className="flex min-w-0 flex-col gap-3" aria-labelledby="ms-profile-other-settings">
        <h3 id="ms-profile-other-settings" className="h4 m-0">
          Others
        </h3>
        <div className="overflow-hidden rounded-(--radius) border border-border px-3.5">
          <div className="flex min-h-[3.5rem] items-center justify-between gap-4 py-2.5">
            <span className="min-w-0">Appearance</span>
            <ToggleGroup
              variant="segmented"
              size="icon-sm"
              value={[themePreference]}
              onValueChange={(next) => {
                const value = next[0];
                if (value === "system" || value === "light" || value === "dark") onUpdateThemePreference(value);
              }}
              aria-label="Appearance"
              data-testid="ms-profile-appearance"
            >
              <Toggle value="system" aria-label="System theme" title="System">
                <DesktopIcon aria-hidden="true" />
              </Toggle>
              <Toggle value="light" aria-label="Light theme" title="Light">
                <SunIcon aria-hidden="true" />
              </Toggle>
              <Toggle value="dark" aria-label="Dark theme" title="Dark">
                <MoonIcon aria-hidden="true" />
              </Toggle>
            </ToggleGroup>
          </div>
        </div>
      </section>
    </Card>
  );
}
