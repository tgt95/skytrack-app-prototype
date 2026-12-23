import { Card, CardContent, CardHeader, CardHeading, CardTitle } from "skytrack-ui/card";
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
    <Card className="min-w-0 gap-5 border-border bg-card" aria-labelledby="ms-profile-notifications">
      <CardHeader>
        <CardHeading>
          <CardTitle id="ms-profile-notifications" role="heading">
            Notifications
          </CardTitle>
        </CardHeading>
      </CardHeader>
      <CardContent>
        <section className="flex min-w-0 flex-col gap-3" aria-labelledby="ms-profile-in-app-activity">
          <h3 id="ms-profile-in-app-activity" className="m-0 text-lg font-medium text-(--foreground)">
            In-app activity
          </h3>
          <div className="overflow-hidden rounded-(--radius) bg-card-nested text-foreground">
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
      </CardContent>
    </Card>
  );
}
