import { useState } from "react";
import { PageHeader } from "skytrack-ui/page-header";
import type { AccountProfile, NotificationPreferences } from "@/features/library/account/account-menu-state";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "@/features/library/account/account-menu-state";
import { ContentPageLayout } from "@/ui/layout/content-page-layout";
import ProfileNotificationsCard from "@/features/library/account/profile-settings-notifications-card";
import ProfilePreferencesCard from "@/features/library/account/profile-settings-preferences-card";
import {
  ProfileSecurityCard,
  ProfileUserInformationCard,
} from "@/features/library/account/profile-settings-user-cards";
import {
  defaultEmailNotificationPreference,
  readEmailNotificationPreference,
  saveEmailNotificationPreference,
} from "@/features/library/account/profile-settings-preferences";
import { DEFAULT_MISSION_DESIGN_PREFERENCES, type MissionDesignPreferences } from "@/shared/mission-design-preferences";
import type { ThemePreference } from "@/shared/theme-preference";

export default function ProfileSettingsPage({
  profile,
  notifications,
  missionDesignPreferences,
  themePreference,
  onSaveProfile,
  onSaveAvatar,
  onChangeNotifications,
  onChangeMissionDesignPreferences,
  onUpdateThemePreference,
  onAnnounce,
}: {
  profile: AccountProfile;
  notifications: NotificationPreferences;
  missionDesignPreferences: MissionDesignPreferences;
  themePreference: ThemePreference;
  onSaveProfile: (name: string, userName: string) => boolean;
  onSaveAvatar: (avatarSrc: string) => boolean;
  onChangeNotifications: (next: NotificationPreferences) => boolean | void;
  onChangeMissionDesignPreferences: (next: MissionDesignPreferences) => boolean | void;
  onUpdateThemePreference: (preference: ThemePreference) => boolean | void;
  onAnnounce: (message: string) => void;
}) {
  const [emailNotifications, setEmailNotifications] = useState(readEmailNotificationPreference);

  const saveProfile = (name: string, userName: string) => {
    return onSaveProfile(name, userName);
  };

  const saveAvatar = (avatarSrc: string) => {
    return onSaveAvatar(avatarSrc);
  };

  const changeNotifications = (next: NotificationPreferences) => {
    return onChangeNotifications(next);
  };

  const changeMissionDesignPreferences = (next: MissionDesignPreferences) => {
    return onChangeMissionDesignPreferences(next);
  };

  const updateThemePreference = (preference: ThemePreference) => {
    return onUpdateThemePreference(preference);
  };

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
      changeMissionDesignPreferences(DEFAULT_MISSION_DESIGN_PREFERENCES),
      changeNotifications(DEFAULT_NOTIFICATION_PREFERENCES),
      updateThemePreference("light"),
      updateEmailNotifications(defaultEmailNotificationPreference()),
    ];
    onAnnounce(
      results.some((saved) => saved === false)
        ? "Some preferences could not be saved in this browser."
        : "Preferences reset to defaults.",
    );
  };

  return (
    <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain" data-testid="ms-profile-page">
      <ContentPageLayout
        titleId="ms-profile-page-title"
        header={
          <PageHeader
            className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 p-6"
            data-testid="ms-lib-page-header-row"
            title={
              <span id="ms-profile-page-title" data-testid="ms-lib-page-header-copy">
                Profile
              </span>
            }
          />
        }
      >
        <div className="mx-auto grid w-full min-w-0 max-w-5xl grid-cols-1 items-start gap-5 lg:max-w-6xl xl:max-w-7xl xl:grid-cols-[minmax(20rem,0.95fr)_minmax(27rem,1.25fr)] xl:gap-6 2xl:max-w-[1600px]">
          <div className="flex min-w-0 flex-col gap-5 xl:gap-6">
            <ProfileUserInformationCard
              profile={profile}
              onSaveProfile={saveProfile}
              onSaveAvatar={saveAvatar}
              onAnnounce={onAnnounce}
            />
            <ProfileSecurityCard />
          </div>
          <div className="flex min-w-0 flex-col gap-5 xl:gap-6">
            <ProfilePreferencesCard
              preferences={missionDesignPreferences}
              themePreference={themePreference}
              onChange={changeMissionDesignPreferences}
              onUpdateThemePreference={updateThemePreference}
              onResetDefault={resetDefaults}
            />
            <ProfileNotificationsCard
              notifications={notifications}
              emailNotifications={emailNotifications}
              onChange={changeNotifications}
              onChangeEmailNotifications={updateEmailNotifications}
            />
          </div>
        </div>
      </ContentPageLayout>
    </main>
  );
}
