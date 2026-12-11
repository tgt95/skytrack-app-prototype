export type FileSizeUnit = "B" | "KB" | "MB" | "GB";

const UNIT_ORDER: FileSizeUnit[] = ["B", "KB", "MB", "GB"];

export interface FileSizeFormatOptions {
  base?: 1000 | 1024;
  minimumUnit?: FileSizeUnit;
  maximumUnit?: FileSizeUnit;
  minimumValue?: number;
  zeroLabel?: string;
  invalidLabel?: string;
  useGrouping?: boolean;
  precision?: Partial<
    Record<
      FileSizeUnit,
      { minimumFractionDigits?: number; maximumFractionDigits?: number }
    >
  >;
  locale?: string | string[];
}

export function formatFileSize(
  bytes: number | null | undefined,
  options: FileSizeFormatOptions = {},
): string {
  if (bytes === 0 && options.zeroLabel !== undefined) return options.zeroLabel;
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return options.invalidLabel ?? "—";
  }

  const base = options.base ?? 1024;
  const minimumIndex = UNIT_ORDER.indexOf(options.minimumUnit ?? "B");
  const maximumIndex = UNIT_ORDER.indexOf(options.maximumUnit ?? "GB");
  let unitIndex = minimumIndex;
  while (unitIndex < maximumIndex && bytes >= base ** (unitIndex + 1)) {
    unitIndex += 1;
  }
  const unit = UNIT_ORDER[unitIndex] ?? "B";
  const value = Math.max(bytes / base ** unitIndex, options.minimumValue ?? 0);
  const precision = options.precision?.[unit] ?? {
    maximumFractionDigits: unit === "B" ? 0 : 1,
  };

  return `${value.toLocaleString(options.locale, {
    ...precision,
    useGrouping: options.useGrouping,
  })} ${unit}`;
}

export function formatCompactBytes(bytes: number | null | undefined): string {
  return formatFileSize(bytes, {
    minimumUnit: "B",
    maximumUnit: "KB",
    precision: {
      B: { maximumFractionDigits: 0 },
      KB: { maximumFractionDigits: 1 },
    },
  });
}

export function formatByteCount(
  bytes: number | null | undefined,
  invalidLabel = "—",
): string {
  return formatFileSize(bytes, { maximumUnit: "B", invalidLabel });
}

export function formatKilobytesOrMegabytes(
  bytes: number,
  { base = 1024, zeroLabel }: { base?: 1000 | 1024; zeroLabel?: string } = {},
): string {
  return formatFileSize(bytes, {
    base,
    minimumUnit: "KB",
    maximumUnit: "MB",
    minimumValue: 1,
    zeroLabel,
    locale: "en-US",
    useGrouping: false,
    precision: {
      KB: { maximumFractionDigits: 0 },
      MB: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
    },
  });
}

export function formatMegabytes(
  bytes: number | null | undefined,
  base: 1000 | 1024 = 1024,
): string {
  return formatFileSize(bytes, {
    base,
    minimumUnit: "MB",
    maximumUnit: "MB",
    locale: "en-US",
    useGrouping: false,
    precision: {
      MB: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
    },
  });
}

export function formatWorldBytes(bytes: number): string {
  return formatFileSize(bytes, {
    base: 1024,
    minimumUnit: "KB",
    maximumUnit: "GB",
    locale: "en-US",
    useGrouping: false,
    precision: {
      KB: { maximumFractionDigits: 0 },
      MB: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
      GB: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
    },
  });
}
