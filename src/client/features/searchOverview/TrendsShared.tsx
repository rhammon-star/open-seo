import { useState } from "react";
import { ReferenceLine } from "recharts";
import { sort } from "remeda";
import { type ChartConfig } from "@/client/components/ui/chart";

export const ptNumber = new Intl.NumberFormat("pt-BR");
const compactNumber = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const monthLabelFormat = new Intl.DateTimeFormat("pt-BR", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export type TrendGranularity = "day" | "month";

export type TrendAnnotation = {
  id: string;
  date: string;
  label: string;
  description?: string;
  kind?: "google_update" | "campaign" | "site_change" | "note";
};

export type SeriesMeta = {
  key: string;
  label: string;
  color: string;
  disabled?: boolean;
  disabledReason?: string;
};

export function formatBucketTick(
  value: string,
  granularity: TrendGranularity,
): string {
  if (granularity === "month") {
    const [year, month] = value.split("-");
    const parsed = Date.UTC(Number(year), Number(month) - 1, 1);
    return Number.isFinite(parsed)
      ? monthLabelFormat.format(new Date(parsed))
      : value;
  }
  const [, month, day] = value.split("-");
  return day && month ? `${day}/${month}` : value;
}

export function formatBucketFull(
  value: string,
  granularity: TrendGranularity,
): string {
  if (granularity === "month") {
    return formatBucketTick(value, "month");
  }
  const [year, month, day] = value.split("-");
  return day && month && year ? `${day}/${month}/${year}` : value;
}

export function formatCompactAxis(value: number): string {
  if (Math.abs(value) < 1000) return ptNumber.format(value);
  return compactNumber.format(value);
}

export function formatNullableCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return ptNumber.format(value);
}

export function bucketKeyOf(date: string, granularity: TrendGranularity): string {
  return granularity === "month" ? date.slice(0, 7) : date.slice(0, 10);
}

export function indexAnnotations(
  annotations: ReadonlyArray<TrendAnnotation>,
  granularity: TrendGranularity,
): Map<string, TrendAnnotation[]> {
  const byBucket = new Map<string, TrendAnnotation[]>();
  for (const annotation of sort(annotations, (a, b) =>
    a.date.localeCompare(b.date),
  )) {
    const key = bucketKeyOf(annotation.date, granularity);
    const list = byBucket.get(key) ?? [];
    list.push(annotation);
    byBucket.set(key, list);
  }
  return byBucket;
}

export function resolveVisibleAnnotations(
  annotations: ReadonlyArray<TrendAnnotation>,
  bucketKeys: ReadonlySet<string>,
  granularity: TrendGranularity,
  showAnnotations: boolean,
) {
  const annotationsByBucket = indexAnnotations(annotations, granularity);
  const visibleAnnotations = showAnnotations
    ? annotations.filter((a) =>
        bucketKeys.has(bucketKeyOf(a.date, granularity)),
      )
    : [];
  const referenceBuckets = showAnnotations
    ? [...annotationsByBucket.entries()]
        .filter(([key]) => bucketKeys.has(key))
        .map(([key, list]) => ({
          key,
          label: list.map((item) => item.label).join(" · "),
        }))
    : [];
  return { annotationsByBucket, visibleAnnotations, referenceBuckets };
}

export function useToggleSet(
  controlled?: ReadonlySet<string>,
  onToggleControlled?: (key: string) => void,
) {
  const [internal, setInternal] = useState<Set<string>>(() => new Set());
  const hidden = controlled ?? internal;
  const toggle = (key: string) => {
    if (onToggleControlled) {
      onToggleControlled(key);
      return;
    }
    setInternal((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };
  return { hidden, toggle };
}

export function toChartConfig(items: ReadonlyArray<SeriesMeta>): ChartConfig {
  const config: ChartConfig = {};
  for (const item of items) {
    config[item.key] = { label: item.label, color: item.color };
  }
  return config;
}

export function LegendToggleGroup({
  label,
  items,
  hidden,
  onToggle,
}: {
  label?: string;
  items: ReadonlyArray<SeriesMeta>;
  hidden: ReadonlySet<string>;
  onToggle: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      {label ? (
        <span className="mr-1 text-[11px] font-medium text-muted-foreground">
          {label}
        </span>
      ) : null}
      {items.map((item) => {
        const pressed = !item.disabled && !hidden.has(item.key);
        return (
          <button
            key={item.key}
            type="button"
            disabled={item.disabled}
            aria-pressed={pressed}
            title={item.disabled ? item.disabledReason : undefined}
            onClick={() => onToggle(item.key)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs transition-opacity disabled:cursor-not-allowed disabled:opacity-40 aria-[pressed=false]:opacity-50"
          >
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AnnotationsControl({
  annotations,
  show,
  onToggle,
}: {
  annotations: ReadonlyArray<TrendAnnotation>;
  show: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={show}
      disabled={annotations.length === 0}
      onClick={() => onToggle(!show)}
      className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs transition-opacity disabled:cursor-not-allowed disabled:opacity-40 aria-[pressed=false]:opacity-60"
    >
      <span
        aria-hidden
        className="inline-flex size-4 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-300"
      >
        G
      </span>
      <span>
        Anotações{annotations.length > 0 ? ` (${annotations.length})` : ""}
      </span>
    </button>
  );
}

export function AnnotationsList({
  annotations,
  granularity,
}: {
  annotations: ReadonlyArray<TrendAnnotation>;
  granularity: TrendGranularity;
}) {
  if (annotations.length === 0) return null;
  return (
    <ul
      aria-label="Anotações no período"
      className="flex flex-wrap gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground"
    >
      {annotations.map((annotation) => (
        <li
          key={annotation.id}
          className="inline-flex items-center gap-1.5 rounded-md bg-muted/60 px-2 py-1"
        >
          <span
            aria-hidden
            className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-300"
          >
            {annotation.kind === "google_update" ? "G" : "•"}
          </span>
          <span className="font-medium text-foreground">
            {formatBucketFull(bucketKeyOf(annotation.date, granularity), granularity)}:
          </span>
          <span>{annotation.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function renderAnnotationLines(
  bucketsWithAnnotations: ReadonlyArray<{ key: string; label: string }>,
) {
  return bucketsWithAnnotations.map((item) => (
    <ReferenceLine
      key={item.key}
      x={item.key}
      stroke="var(--primary)"
      strokeDasharray="3 3"
      strokeOpacity={0.55}
    />
  ));
}

export function EmptyTrendCard({
  title,
  message,
  headerAction,
}: {
  title: string;
  message: string;
  headerAction?: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        {headerAction}
      </div>
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        {message}
      </p>
    </section>
  );
}
