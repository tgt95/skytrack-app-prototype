import skytrackLogo from "@/assets/skytrack-logo.svg";
import { AvatarLabel } from "@/ui/components/avatar-label";
import { getAccountAttributionLabel, getAccountAvatarSrc } from "@/shared/account-identity";
import { SkyTooltip } from "@/ui/components/sky-tooltip";

export function TemplateAttribution({
  byline,
  className,
  labelClassName,
}: {
  byline: string;
  className?: string;
  labelClassName?: string;
}) {
  const author = byline.replace(/^By\s+/iu, "").trim();
  const isSkyTrack = author === "SkyTrack Team" || author === "SkyTrack";
  const label = isSkyTrack ? "SkyTrack" : getAccountAttributionLabel(author);
  return (
    <SkyTooltip content={`Author: ${label}`}>
      <span className="inline-flex">
        <AvatarLabel
          label={label}
          imageSrc={isSkyTrack ? skytrackLogo : getAccountAvatarSrc(author)}
          className={className}
          labelClassName={labelClassName}
        />
      </span>
    </SkyTooltip>
  );
}
