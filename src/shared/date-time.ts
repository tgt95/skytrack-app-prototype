export function formatCompactTimestamp(
  value: string | null,
  now = Date.now(),
): string {
  if (!value) return "—";
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "—";

  const elapsed = Math.max(0, now - timestamp);
  if (elapsed < 60_000) return "Now";
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)}m`;
  if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)}h`;
  if (elapsed < 7 * 86_400_000) return `${Math.floor(elapsed / 86_400_000)}d`;

  const yearBefore = new Date(now);
  yearBefore.setFullYear(yearBefore.getFullYear() - 1);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: timestamp < yearBefore.getTime() ? "numeric" : undefined,
  }).format(timestamp);
}

export function formatDurationClock(
  seconds: number,
  { padMinutes = false }: { padMinutes?: boolean } = {},
): string {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const minuteText = padMinutes ? String(minutes).padStart(2, "0") : minutes;
  return `${minuteText}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

export function formatDecimalSeconds(seconds: number): string {
  return `${seconds.toFixed(1)} s`;
}

export function formatLocalDate(value: string | number | Date): string {
  const date =
    value instanceof Date
      ? value
      : typeof value === "number"
        ? new Date(value)
        : new Date(value);
  return date.toLocaleDateString();
}
