import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";

export function canManageDroneProfile(
  profile: Pick<WorkspaceDroneProfile, "ownerName">,
  currentUserName: string,
): boolean {
  return (
    Boolean(currentUserName) &&
    profile.ownerName === currentUserName &&
    profile.ownerName !== "SkyTrack"
  );
}
