import { Card } from "skytrack-ui/card";
import type { NotificationPreferences } from "@/features/library/account/account-menu-state";
import { ProfileSwitchRow } from "@/features/library/account/profile-settings-controls";

export default function ProfileNotificationsCard({
  notifications,
  emailNotifications,
  onChange,
  onChangeEmailNotifications,
}: {
  notifications: NotificationPreferences;
  emailNotifications: boolean;
  onChange: (next: NotificationPreferences) => boolean | void;
  onChangeEmailNotifications: (enabled: boolean) => void;
}) {
  return (
    <Card size="lg" className="min-w-0 gap-5 border-border bg-card" aria-labelledby="ms-profile-notifications">
      <h2 id="ms-profile-notifications" className="h3 m-0">
        Notifications
      </h2>
      <section className="flex min-w-0 flex-col gap-3" aria-labelledby="ms-profile-in-app-activity">
        <h3 id="ms-profile-in-app-activity" className="h4 m-0">
          In-app activity
        </h3>
        <div className="overflow-hidden rounded-(--radius) border border-border px-3.5">
          <ProfileSwitchRow
            label="Mission activity"
            description="Updates to missions in your workspace."
            checked={notifications.missionActivity}
            onChange={(missionActivity) => onChange({ ...notifications, missionActivity })}
          />
          <ProfileSwitchRow
            label="Shared project activity"
            description="Changes to projects shared with you."
            checked={notifications.sharedProjectActivity}
            onChange={(sharedProjectActivity) => onChange({ ...notifications, sharedProjectActivity })}
          />
          <ProfileSwitchRow
            label="Workspace updates"
            description="Changes to workspace resources and access."
            checked={notifications.workspaceUpdates}
            onChange={(workspaceUpdates) => onChange({ ...notifications, workspaceUpdates })}
          />
          <ProfileSwitchRow
            label="Email notifications"
            checked={emailNotifications}
            onChange={onChangeEmailNotifications}
            last
          />
        </div>
      </section>
    </Card>
  );
}
