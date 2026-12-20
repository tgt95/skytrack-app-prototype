import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import { getNameInitials } from "@/shared/name-initials";
import { resolvePublicAssetUrl } from "@/shared/public-asset-url";

export function AvatarLabel({
  label,
  imageSrc,
  initials,
  className = "inline-flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground",
  avatarClassName = "size-6",
  fallbackClassName,
  labelClassName = "truncate",
  testId,
  avatarTestId,
  avatarLabel,
  avatarWrapper,
}: {
  label: string;
  imageSrc?: string;
  initials?: string;
  className?: string;
  avatarClassName?: string;
  fallbackClassName?: string;
  labelClassName?: string;
  testId?: string;
  avatarTestId?: string;
  avatarLabel?: string;
  avatarWrapper?: (avatar: ReactNode) => ReactNode;
}) {
  const avatar = (
    <Avatar aria-hidden="true" className={avatarClassName} data-testid={avatarTestId}>
      {imageSrc ? <AvatarImage src={resolvePublicAssetUrl(imageSrc, import.meta.env.BASE_URL)} alt="" /> : null}
      <AvatarFallback className={fallbackClassName}>{initials ?? getNameInitials(label)}</AvatarFallback>
    </Avatar>
  );
  const avatarContent = avatarWrapper ? (
    avatarWrapper(avatar)
  ) : avatarLabel ? (
    <span role="img" aria-label={avatarLabel} title={avatarLabel} tabIndex={0} className="inline-flex shrink-0">
      {avatar}
    </span>
  ) : (
    avatar
  );

  return (
    <span className={className} data-testid={testId}>
      {avatarContent}
      <span className={labelClassName}>{label}</span>
    </span>
  );
}
