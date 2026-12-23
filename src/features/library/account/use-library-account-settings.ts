import { useEffect, useState } from "react";
import {
  readMissionDesignPreferences,
  saveMissionDesignPreferences,
  type MissionDesignPreferences,
} from "@/shared/mission-design-preferences";
import {
  applyThemePreference,
  readThemePreference,
  saveThemePreference,
  THEME_PREFERENCE_CHANGE_EVENT,
  type ThemePreference,
} from "@/shared/theme-preference";
import type { AccountMenuPanel } from "@/ui/components/account-menu";
import { libraryToastManager } from "@/features/library/library-toast-manager";
import {
  readAccountProfile,
  readNotificationPreferences,
  saveAccountProfile,
  saveNotificationPreferences,
  type AccountProfile,
  type NotificationPreferences,
} from "./account-menu-state.ts";

export function useLibraryAccountSettings(onAnnounce: (text: string) => void) {
  const [accountProfile, setAccountProfile] = useState<AccountProfile>(readAccountProfile);
  const [notificationPreferences, setNotificationPreferences] =
    useState<NotificationPreferences>(readNotificationPreferences);
  const [accountPanel, setAccountPanel] = useState<AccountMenuPanel | null>(null);
  const [themePreference, setThemePreference] = useState<ThemePreference>(readThemePreference);
  const [missionDesignPreferences, setMissionDesignPreferences] =
    useState<MissionDesignPreferences>(readMissionDesignPreferences);

  useEffect(() => {
    const syncThemePreference = (event: Event) => {
      const preference = (event as CustomEvent<ThemePreference>).detail;
      if (preference === "light" || preference === "dark" || preference === "system") {
        setThemePreference(preference);
      }
    };
    window.addEventListener(THEME_PREFERENCE_CHANGE_EVENT, syncThemePreference);
    return () => window.removeEventListener(THEME_PREFERENCE_CHANGE_EVENT, syncThemePreference);
  }, []);

  const updateAccountProfile = (name: string, userName = accountProfile.userName): boolean => {
    const next = { ...accountProfile, name: name.trim(), userName: userName.trim() };
    if (!next.name || !next.userName) return false;
    if (!saveAccountProfile(next)) {
      onAnnounce("Display name could not be saved in this browser.");
      return false;
    }
    setAccountProfile(next);
    onAnnounce("Personal information saved on this browser.");
    return true;
  };

  const updateAccountAvatar = (avatarSrc: string): boolean => {
    const next = { ...accountProfile, avatarSrc };
    if (!saveAccountProfile(next)) {
      onAnnounce("Profile photo could not be saved in this browser.");
      return false;
    }
    setAccountProfile(next);
    onAnnounce("Profile photo saved on this browser.");
    libraryToastManager.add({ title: "Profile photo updated.", type: "success" });
    return true;
  };

  const updateNotificationPreferences = (next: NotificationPreferences): boolean => {
    setNotificationPreferences(next);
    if (!saveNotificationPreferences(next)) {
      onAnnounce("Notification preferences could not be saved in this browser.");
      return false;
    }
    onAnnounce("Notification preferences saved on this browser.");
    return true;
  };

  const updateThemePreference = (next: ThemePreference): boolean => {
    setThemePreference(next);
    window.dispatchEvent(new CustomEvent(THEME_PREFERENCE_CHANGE_EVENT, { detail: next }));
    applyThemePreference(next);
    if (!saveThemePreference(next)) {
      onAnnounce("Theme changed, but the preference could not be saved in this browser.");
      return false;
    } else {
      onAnnounce(`${next === "system" ? "System" : next === "dark" ? "Dark" : "Light"} theme selected.`);
      return true;
    }
  };

  const updateMissionDesignPreferences = (next: MissionDesignPreferences): boolean => {
    if (
      next.mapRenderQuality !== "performance" &&
      next.mapRenderQuality !== "balanced" &&
      next.mapRenderQuality !== "high"
    ) {
      onAnnounce("Map render quality setting is unsupported.");
      return false;
    }
    if (
      !Number.isFinite(next.targetSpeedMS) ||
      next.targetSpeedMS < 0.1 ||
      next.targetSpeedMS > 30 ||
      !Number.isFinite(next.takeoffAltitudeM) ||
      next.takeoffAltitudeM < 0 ||
      next.takeoffAltitudeM > 500 ||
      !Number.isFinite(next.areaLineSpacingM) ||
      next.areaLineSpacingM < 0.1 ||
      next.areaLineSpacingM > 100
    ) {
      onAnnounce("Mission Design values are outside their supported ranges.");
      return false;
    }
    setMissionDesignPreferences(next);
    if (!saveMissionDesignPreferences(next)) {
      onAnnounce("Mission Design preferences could not be saved in this browser.");
      return false;
    }
    onAnnounce("Mission Design preferences saved in this browser.");
    return true;
  };

  return {
    accountProfile,
    notificationPreferences,
    accountPanel,
    setAccountPanel,
    themePreference,
    missionDesignPreferences,
    updateAccountProfile,
    updateAccountAvatar,
    updateNotificationPreferences,
    updateThemePreference,
    updateMissionDesignPreferences,
  };
}
