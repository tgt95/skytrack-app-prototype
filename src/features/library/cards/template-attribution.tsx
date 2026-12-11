import skytrackLogo from "@/assets/skytrack-logo.svg";
import { AvatarLabel } from "@/ui/components/avatar-label";

export function TemplateAttribution({ byline }: { byline: string }) {
  const author = byline.replace(/^By\s+/iu, "").trim();
  const isSkyTrack = author === "SkyTrack Team" || author === "SkyTrack";
  const label = isSkyTrack ? "SkyTrack" : author;
  return (
    <AvatarLabel
      label={label}
      imageSrc={isSkyTrack ? skytrackLogo : undefined}
    />
  );
}
