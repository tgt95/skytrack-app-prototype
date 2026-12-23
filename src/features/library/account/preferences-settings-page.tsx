import { useState } from "react";
import type { NotificationPreferences } from "@/features/library/account/account-menu-state";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "@/features/library/account/account-menu-state";
import ProfileNotificationsCard from "@/features/library/account/profile-settings-notifications-card";
import ProfilePreferencesCard from "@/features/library/account/profile-settings-preferences-card";
import {
  defaultEmailNotificationPreference,
  readEmailNotificationPreference,
  saveEmailNotificationPreference,
} from "@/features/library/account/profile-settings-preferences";
import { ContentPageHeader, ContentPageLayout } from "@/ui/layout/content-page-layout";
import { DEFAULT_MISSION_DESIGN_PREFERENCES, type MissionDesignPreferences } from "@/shared/mission-design-preferences";
import type { ThemePreference } from "@/shared/theme-preference";

export default function PreferencesSettingsPage({
  notifications,
  missionDesignPreferences,
  themePreference,
  onChangeNotifications,
  onChangeMissionDesignPreferences,
  onUpdateThemePreference,
  onAnnounce,
}: {
  notifications: NotificationPreferences;
  missionDesignPreferences: MissionDesignPreferences;
  themePreference: ThemePreference;
  onChangeNotifications: (next: NotificationPreferences) => boolean | void;
  onChangeMissionDesignPreferences: (next: MissionDesignPreferences) => boolean | void;
  onUpdateThemePreference: (preference: ThemePreference) => boolean | void;
  onAnnounce: (message: string) => void;
}) {
  const [emailNotifications, setEmailNotifications] = useState(readEmailNotificationPreference);

  const updateEmailNotifications = (enabled: boolean): boolean => {
    setEmailNotifications(enabled);
    if (!saveEmailNotificationPreference(enabled)) {
      onAnnounce("Email notification preference could not be saved in this browser.");
      return false;
    }
    onAnnounce("Email notification preference saved on this browser.");
    return true;
  };

  const resetDefaults = () => {
    const results = [
      onChangeMissionDesignPreferences(DEFAULT_MISSION_DESIGN_PREFERENCES),
      onChangeNotifications(DEFAULT_NOTIFICATION_PREFERENCES),
      onUpdateThemePreference("light"),
      updateEmailNotifications(defaultEmailNotificationPreference()),
    ];
    onAnnounce(
      results.some((saved) => saved === false)
        ? "Some preferences could not be saved in this browser."
        : "Preferences reset to defaults.",
    );
  };

  return (
    <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain" data-testid="ms-preferences-page">
      <ContentPageLayout
        titleId="ms-preferences-page-title"
        header={<ContentPageHeader title="Preferences" titleId="ms-preferences-page-title" />}
      >
        <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col items-start gap-5 lg:max-w-6xl xl:gap-6 2xl:max-w-400">
          <div className="flex w-full min-w-0 flex-col gap-5 xl:gap-6">
            <ProfilePreferencesCard
              preferences={missionDesignPreferences}
              themePreference={themePreference}
              onChange={onChangeMissionDesignPreferences}
              onUpdateThemePreference={onUpdateThemePreference}
              onResetDefault={resetDefaults}
            />
            <ProfileNotificationsCard
              notifications={notifications}
              emailNotifications={emailNotifications}
              onChange={onChangeNotifications}
              onChangeEmailNotifications={updateEmailNotifications}
            />
          </div>
        </div>
      </ContentPageLayout>
    </main>
  );
}
