import { useEffect, useState } from "react";
import { formatCompactTimestamp } from "@/shared/date-time";
import { SkyTooltip } from "@/ui/components/sky-tooltip";

export function CompactTimestamp({ updatedAt }: { updatedAt: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);
  const timestamp = updatedAt ? Date.parse(updatedAt) : Number.NaN;
  const fullDate = Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(timestamp)
    : "Edit time unavailable";

  return (
    <SkyTooltip content={Number.isFinite(timestamp) ? `Last edited: ${fullDate}` : fullDate}>
      <time
        dateTime={Number.isFinite(timestamp) ? (updatedAt ?? undefined) : undefined}
        aria-label={fullDate}
        title={fullDate}
        className="whitespace-nowrap text-right text-sm text-muted-foreground"
      >
        {formatCompactTimestamp(updatedAt, now)}
      </time>
    </SkyTooltip>
  );
}
