import { useEffect, useRef, useState, type FormEvent } from "react";
import { PencilSimpleIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { Card, CardContent, CardHeader, CardHeading, CardTitle, CardToolbar } from "skytrack-ui/card";
import { DataList, DataListItem, DataListLabel, DataListValue } from "skytrack-ui/data-list";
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
import type { WorkspacePlan } from "@/features/library/workspace/workspace-data";
import { DEFAULT_ACCOUNT_AVATAR } from "@/shared/account-identity";
import { getNameInitials } from "@/shared/name-initials";
import { resolvePublicAssetUrl } from "@/shared/public-asset-url";

const MAX_AVATAR_FILE_SIZE = 12_000_000;
const MAX_AVATAR_DIMENSION = 512;
const MAX_AVATAR_DATA_URL_LENGTH = 1_500_000;

async function prepareAvatarDataUrl(file: File): Promise<string | null> {
  if (!file.type.startsWith("image/") || file.size > MAX_AVATAR_FILE_SIZE) return null;

  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_AVATAR_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) return null;

    context.drawImage(bitmap, 0, 0, width, height);
    let dataUrl = canvas.toDataURL("image/webp", 0.84);
    if (!dataUrl.startsWith("data:image/webp;") || dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);
      dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    }

    return dataUrl.length <= MAX_AVATAR_DATA_URL_LENGTH ? dataUrl : null;
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}

export function ProfileUserInformationCard({
  profile,
  seat,
  onSaveProfile,
  onSaveAvatar,
  onAnnounce,
}: {
  profile: AccountProfile;
  seat: WorkspacePlan;
  onSaveProfile: (name: string, userName: string) => boolean;
  onSaveAvatar: (avatarSrc: string) => boolean;
  onAnnounce: (message: string) => void;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState(profile.name);
  const [userName, setUserName] = useState(profile.userName);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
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
    if (!file.type.startsWith("image/")) {
      onAnnounce("Choose an image file.");
      return;
    }
    if (file.size > MAX_AVATAR_FILE_SIZE) {
      onAnnounce("Choose an image under 12 MB.");
      return;
    }
    const dataUrl = await prepareAvatarDataUrl(file);
    if (!dataUrl) {
      onAnnounce("Profile photo could not be read.");
      return;
    }
    if (onSaveAvatar(dataUrl)) setAvatarPreview(dataUrl);
  };

  const avatarSrc = avatarPreview ?? profile.avatarSrc ?? DEFAULT_ACCOUNT_AVATAR;

  return (
    <Card className="min-w-0 gap-5 border-border bg-card" aria-labelledby="ms-profile-user-information">
      <CardHeader>
        <CardHeading>
          <CardTitle id="ms-profile-user-information" role="heading">
            Personal information
          </CardTitle>
          <CardToolbar aria-label="Personal information actions">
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
          </CardToolbar>
        </CardHeading>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <Avatar className="size-20" aria-label={`${profile.name} profile photo`}>
            <AvatarImage key={avatarSrc} src={resolvePublicAssetUrl(avatarSrc)} alt="" />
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
            accept="image/*"
            aria-label="Choose profile photo"
            onChange={(event) => {
              void uploadAvatar(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
        </div>
        <DataList
          orientation="vertical"
          className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2"
          aria-labelledby="ms-profile-user-information"
        >
          <DataListItem>
            <DataListLabel>Display name</DataListLabel>
            <DataListValue>{profile.name}</DataListValue>
          </DataListItem>
          <DataListItem>
            <DataListLabel>User name</DataListLabel>
            <DataListValue>{profile.userName}</DataListValue>
          </DataListItem>
          <DataListItem>
            <DataListLabel>Email</DataListLabel>
            <DataListValue>{profile.email}</DataListValue>
          </DataListItem>
          <DataListItem>
            <DataListLabel>Identity provider</DataListLabel>
            <DataListValue>Microsoft</DataListValue>
          </DataListItem>
          <DataListItem className="flex flex-col items-start gap-2 sm:col-span-2">
            <DataListLabel>Seat</DataListLabel>
            <DataListValue>
              <Badge count={seat.toUpperCase()} variant="subtle" className="rounded-(--radius)" />
            </DataListValue>
          </DataListItem>
        </DataList>
      </CardContent>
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
    <Card className="min-w-0 gap-5 border-border bg-card" aria-labelledby="ms-profile-security">
      <CardHeader>
        <CardHeading>
          <CardTitle id="ms-profile-security" role="heading">
            Security
          </CardTitle>
        </CardHeading>
      </CardHeader>
      <CardContent>
        <div className="overflow-hidden rounded-(--radius) bg-card-nested">
          <FieldRoot
            name="profile-password"
            orientation="horizontal"
            className="min-h-14 grid-cols-[minmax(0,1fr)_auto] gap-3 px-3.5 py-3"
          >
            <FieldLabel nativeLabel={false} render={<span />} className="min-w-0">
              Password
            </FieldLabel>
            <span className="justify-self-end text-sm text-muted-foreground">Managed by Microsoft</span>
          </FieldRoot>
          <FieldRoot
            name="profile-two-factor"
            orientation="horizontal"
            className="min-h-14 grid-cols-[minmax(0,1fr)_auto] gap-3 border-t border-border px-3.5 py-3"
          >
            <FieldLabel nativeLabel={false} render={<span />} className="min-w-0">
              Two-factor authentication
            </FieldLabel>
            <span className="justify-self-end text-sm text-muted-foreground">Managed by Microsoft</span>
          </FieldRoot>
        </div>
      </CardContent>
    </Card>
  );
}

export function ProfileDangerZoneCard() {
  return (
    <Card className="min-w-0 gap-5 border-border bg-card" aria-labelledby="ms-profile-danger-zone">
      <CardHeader>
        <CardHeading>
          <CardTitle id="ms-profile-danger-zone" role="heading">
            Danger zone
          </CardTitle>
        </CardHeading>
      </CardHeader>
      <CardContent>
        <FieldRoot
          name="profile-delete-account"
          orientation="horizontal"
          className="min-h-16 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 rounded-(--radius) bg-card-nested px-3.5 py-3"
        >
          <FieldLabel id="ms-profile-delete-account-label" nativeLabel={false} className="min-w-0">
            <span className="block">Delete account</span>
            <span className="mt-1 block font-normal text-muted-foreground">
              Permanently delete your account and the workspaces only you belong to.
            </span>
          </FieldLabel>
          <Button
            type="button"
            variant="destructive"
            aria-label="Delete account"
            aria-describedby="ms-profile-delete-account-description"
            className="row-span-2 justify-self-end"
          >
            Delete
          </Button>
        </FieldRoot>
      </CardContent>
    </Card>
  );
}
