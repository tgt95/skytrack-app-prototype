export const DEFAULT_ACCOUNT_NAME = "Tuan Trinh";
export const DEFAULT_ACCOUNT_AVATAR = "/avatars/tuan-trinh.png";

export function getAccountAttributionLabel(name: string, currentUserName = DEFAULT_ACCOUNT_NAME) {
  return name === currentUserName ? `${name} (Me)` : name;
}

export function getAccountAvatarSrc(name: string) {
  return name === DEFAULT_ACCOUNT_NAME ? DEFAULT_ACCOUNT_AVATAR : undefined;
}
