import { useEffect, useRef, useState, type FormEvent } from "react";
import { PencilSimpleIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { Card } from "skytrack-ui/card";
import {
  Dialog,
  DialogBackdrop,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import { FieldControl, FieldLabel, FieldRoot } from "skytrack-ui/field";
import type { AccountProfile } from "@/features/library/account/account-menu-state";
import { DEFAULT_ACCOUNT_AVATAR } from "@/shared/account-identity";
import { getNameInitials } from "@/shared/name-initials";
import { resolvePublicAssetUrl } from "@/shared/public-asset-url";
import { ProfileDetail } from "@/features/library/account/profile-settings-controls";

export function ProfileUserInformationCard({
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
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState(profile.name);
  const [userName, setUserName] = useState(profile.userName);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(profile.name);
    setUserName(profile.userName);
  }, [profile.name, profile.userName]);

  const saveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (onSaveProfile(name, userName)) setEditOpen(false);
  };

  const uploadAvatar = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(?:png|jpeg|webp|gif)$/u.test(file.type) || file.size > 1_000_000) {
      onAnnounce("Choose a PNG, JPEG, WebP, or GIF image under 1 MB.");
      return;
    }
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
    if (dataUrl) {
      onSaveAvatar(dataUrl);
    } else {
      onAnnounce("Profile photo could not be read.");
    }
  };

  return (
    <Card size="lg" className="min-w-0 gap-5 border-border bg-card" aria-labelledby="ms-profile-user-information">
      <div className="flex items-start justify-between gap-4">
        <h2 id="ms-profile-user-information" className="h3 m-0">
          Personal information
        </h2>
        <Button
          variant="outline"
          size="icon"
          aria-label="Edit personal information"
          title="Edit personal information"
          data-testid="ms-profile-edit-information"
          onClick={() => setEditOpen(true)}
        >
          <PencilSimpleIcon aria-hidden="true" />
        </Button>
      </div>
      <div className="flex items-center gap-4">
        <Avatar size="lg" aria-label={`${profile.name} profile photo`}>
          <AvatarImage src={resolvePublicAssetUrl(profile.avatarSrc ?? DEFAULT_ACCOUNT_AVATAR)} alt="" />
          <AvatarFallback>{getNameInitials(profile.name)}</AvatarFallback>
        </Avatar>
        <Button variant="outline" onClick={() => fileInputRef.current?.click()} data-testid="ms-profile-upload-photo">
          <UploadSimpleIcon aria-hidden="true" />
          Upload photo
        </Button>
        <input
          ref={fileInputRef}
          className="sr-only"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          aria-label="Choose profile photo"
          onChange={(event) => {
            void uploadAvatar(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </div>
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
        <ProfileDetail label="Display name" value={profile.name} />
        <ProfileDetail label="User name" value={profile.userName} />
        <ProfileDetail label="Email" value={profile.email} />
        <ProfileDetail label="Identity provider" value="Microsoft" />
        <div className="flex flex-col items-start gap-2 sm:col-span-2">
          <span className="text-sm text-muted-foreground">Seat</span>
          <Badge count="PRO" variant="subtle" className="rounded-(--radius)" />
        </div>
      </div>
      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (open) {
            setName(profile.name);
            setUserName(profile.userName);
          }
        }}
      >
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup
            aria-label="Edit personal information"
            className="w-[min(64rem,calc(100vw-2rem))] gap-7 p-8 [@media_(max-width:_32.5rem)]:p-5"
            data-testid="ms-profile-edit-dialog"
          >
            <DialogHeader>
              <DialogTitle>Edit personal information</DialogTitle>
            </DialogHeader>
            <form className="flex flex-col gap-6" onSubmit={saveProfile}>
              <div className="flex flex-col gap-5">
                <FieldRoot name="profile-display-name" className="flex flex-col gap-2">
                  <FieldLabel>Display name</FieldLabel>
                  <FieldControl
                    aria-label="Display name"
                    autoFocus
                    maxLength={80}
                    required
                    value={name}
                    onValueChange={setName}
                    className="h-12 rounded-(--radius) border border-input bg-background px-3 text-foreground"
                  />
                </FieldRoot>
                <FieldRoot name="profile-user-name" className="flex flex-col gap-2">
                  <FieldLabel>User name</FieldLabel>
                  <FieldControl
                    aria-label="User name"
                    maxLength={32}
                    required
                    value={userName}
                    onValueChange={setUserName}
                    className="h-12 rounded-(--radius) border border-input bg-background px-3 text-foreground"
                  />
                </FieldRoot>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setEditOpen(false)}
                  data-testid="ms-profile-edit-cancel"
                >
                  Cancel
                </Button>
                <Button type="submit" data-testid="ms-profile-edit-save">
                  Save changes
                </Button>
              </DialogFooter>
            </form>
          </DialogPopup>
        </DialogPortal>
      </Dialog>
    </Card>
  );
}

export function ProfileSecurityCard() {
  return (
    <Card size="lg" className="min-w-0 gap-5 border-border bg-card" aria-labelledby="ms-profile-security">
      <h2 id="ms-profile-security" className="h3 m-0">
        Security
      </h2>
      <div className="overflow-hidden rounded-(--radius) border border-border">
        <div className="flex min-h-14 items-center justify-between gap-3 px-3.5 py-3">
          <span>Password</span>
          <span className="text-sm text-muted-foreground">Managed by Microsoft</span>
        </div>
        <div className="flex min-h-14 items-center justify-between gap-3 border-t border-border px-3.5 py-3">
          <span>Two-factor authentication</span>
          <span className="text-sm text-muted-foreground">Managed by Microsoft</span>
        </div>
      </div>
    </Card>
  );
}
