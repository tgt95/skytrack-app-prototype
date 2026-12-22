import { STORAGE_KEYS } from "@/shared/storage-keys";
import { DEFAULT_ACCOUNT_AVATAR, DEFAULT_ACCOUNT_NAME } from "@/shared/account-identity";

export type AccountProfile = {
  name: string;
  userName: string;
  email: string;
  avatarSrc?: string;
};

export type NotificationPreferences = {
  missionActivity: boolean;
  sharedProjectActivity: boolean;
  workspaceUpdates: boolean;
};

export const DEFAULT_ACCOUNT_PROFILE: AccountProfile = {
  name: DEFAULT_ACCOUNT_NAME,
  userName: "tuan.tg",
  email: "tuan.trinh@skytrack.com",
  avatarSrc: DEFAULT_ACCOUNT_AVATAR,
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  missionActivity: true,
  sharedProjectActivity: true,
  workspaceUpdates: false,
};

export function readAccountProfile(): AccountProfile {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEYS.accountProfile);
    if (!stored) return DEFAULT_ACCOUNT_PROFILE;

    const value: unknown = JSON.parse(stored);
    if (!value || typeof value !== "object") return DEFAULT_ACCOUNT_PROFILE;

    const profile = value as Partial<AccountProfile>;
    return {
      name:
        typeof profile.name === "string" && profile.name.trim() ? profile.name.trim() : DEFAULT_ACCOUNT_PROFILE.name,
      userName:
        typeof profile.userName === "string" && profile.userName.trim()
          ? profile.userName.trim()
          : DEFAULT_ACCOUNT_PROFILE.userName,
      email: DEFAULT_ACCOUNT_PROFILE.email,
      avatarSrc:
        typeof profile.avatarSrc === "string" && isUploadedAvatar(profile.avatarSrc)
          ? profile.avatarSrc
          : DEFAULT_ACCOUNT_PROFILE.avatarSrc,
    };
  } catch {
    return DEFAULT_ACCOUNT_PROFILE;
  }
}

export function saveAccountProfile(profile: AccountProfile): boolean {
  try {
    const savedProfile: Pick<AccountProfile, "name" | "userName"> & { avatarSrc?: string } = {
      name: profile.name.trim(),
      userName: profile.userName.trim(),
    };
    if (profile.avatarSrc && isUploadedAvatar(profile.avatarSrc)) savedProfile.avatarSrc = profile.avatarSrc;
    window.localStorage.setItem(STORAGE_KEYS.accountProfile, JSON.stringify(savedProfile));
    return true;
  } catch {
    return false;
  }
}

export function isUploadedAvatar(value: string): boolean {
  return /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(value) && value.length <= 1_500_000;
}

export function readNotificationPreferences(): NotificationPreferences {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEYS.accountNotifications);
    if (!stored) return DEFAULT_NOTIFICATION_PREFERENCES;

    const value: unknown = JSON.parse(stored);
    if (!value || typeof value !== "object") return DEFAULT_NOTIFICATION_PREFERENCES;

    const preferences = value as Partial<NotificationPreferences>;
    return {
      missionActivity:
        typeof preferences.missionActivity === "boolean"
          ? preferences.missionActivity
          : DEFAULT_NOTIFICATION_PREFERENCES.missionActivity,
      sharedProjectActivity:
        typeof preferences.sharedProjectActivity === "boolean"
          ? preferences.sharedProjectActivity
          : DEFAULT_NOTIFICATION_PREFERENCES.sharedProjectActivity,
      workspaceUpdates:
        typeof preferences.workspaceUpdates === "boolean"
          ? preferences.workspaceUpdates
          : DEFAULT_NOTIFICATION_PREFERENCES.workspaceUpdates,
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
}

export function saveNotificationPreferences(preferences: NotificationPreferences): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.accountNotifications, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}
