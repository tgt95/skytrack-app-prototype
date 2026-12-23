import type { AccountProfile } from "@/features/library/account/account-menu-state";
import { ContentPageHeader, ContentPageLayout } from "@/ui/layout/content-page-layout";
import {
  ProfileSecurityCard,
  ProfileUserInformationCard,
} from "@/features/library/account/profile-settings-user-cards";

export default function ProfileSettingsPage({
  profile,
  onSaveProfile,
  onSaveAvatar,
  onAnnounce,
}: {
  profile: AccountProfile;
  onSaveProfile: (name: string, userName: string) => boolean;
  onSaveAvatar: (avatarSrc: string) => boolean;
  onAnnounce: (message: string) => void;
}) {
  return (
    <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain" data-testid="ms-profile-page">
      <ContentPageLayout
        titleId="ms-profile-page-title"
        header={<ContentPageHeader title="Profile" titleId="ms-profile-page-title" />}
      >
        <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col items-start gap-5 xl:gap-6">
          <div className="flex w-full min-w-0 flex-col gap-5 xl:gap-6">
            <ProfileUserInformationCard
              profile={profile}
              onSaveProfile={onSaveProfile}
              onSaveAvatar={onSaveAvatar}
              onAnnounce={onAnnounce}
            />
            <ProfileSecurityCard />
          </div>
        </div>
      </ContentPageLayout>
    </main>
  );
}
