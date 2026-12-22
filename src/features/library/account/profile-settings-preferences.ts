import { STORAGE_KEYS } from "@/shared/storage-keys";

const DEFAULT_EMAIL_NOTIFICATIONS = true;

export function readEmailNotificationPreference(): boolean {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEYS.profileEmailNotifications);
    return stored === null ? DEFAULT_EMAIL_NOTIFICATIONS : stored === "true";
  } catch {
    return DEFAULT_EMAIL_NOTIFICATIONS;
  }
}

export function saveEmailNotificationPreference(enabled: boolean): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEYS.profileEmailNotifications, String(enabled));
    return true;
  } catch {
    return false;
  }
}

export function defaultEmailNotificationPreference(): boolean {
  return DEFAULT_EMAIL_NOTIFICATIONS;
}
