export type WeightLevel = "light" | "medium" | "heavy";

const WEIGHT_CONFIG: Record<WeightLevel, { label: string; bars: number; barClass: string }> = {
  light: { label: "Light", bars: 1, barClass: "bg-info" },
  medium: { label: "Medium", bars: 2, barClass: "bg-warning" },
  heavy: { label: "Heavy", bars: 3, barClass: "bg-destructive" },
};

export function WeightIndicator({ weight }: { weight: WeightLevel }) {
  const config = WEIGHT_CONFIG[weight];
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <span key={index} className={`h-3 w-1 rounded-[1px] ${index < config.bars ? config.barClass : "bg-muted"}`} />
        ))}
      </span>
      <span>{config.label}</span>
    </span>
  );
}
