import { useState } from "react";
import { Line, LineChart } from "recharts";
import { sort } from "remeda";
import {
  ChartGrid,
  ChartXAxis,
  ChartYAxis,
} from "@/client/components/ChartAxes";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/client/components/ui/chart";
import {
  AnnotationsControl,
  AnnotationsList,
  bucketKeyOf,
  EmptyTrendCard,
  formatBucketFull,
  formatBucketTick,
  formatCompactAxis,
  formatNullableCount,
  indexAnnotations,
  LegendToggleGroup,
  renderAnnotationLines,
  toChartConfig,
  useToggleSet,
  type SeriesMeta,
  type TrendAnnotation,
  type TrendGranularity,
} from "./TrendsShared";

export type TrafficTrendPoint = {
  date: string;
  organic: number | null;
  paid: number | null;
  branded: number | null;
};

const TRAFFIC_SERIES: ReadonlyArray<SeriesMeta> = [
  { key: "organic", label: "Tráfego orgânico", color: "var(--chart-1)" },
  { key: "paid", label: "Tráfego pago", color: "var(--chart-3)" },
  { key: "branded", label: "Tráfego com marca", color: "#8b5cf6" },
];

function sumNullable(values: Array<number | null>): number | null {
  let sum = 0;
  let hasAny = false;
  for (const value of values) {
    if (value === null) continue;
    sum += value;
    hasAny = true;
  }
  return hasAny ? sum : null;
}

export function aggregateTrafficByGranularity(
  series: ReadonlyArray<TrafficTrendPoint>,
  granularity: TrendGranularity,
): TrafficTrendPoint[] {
  const ordered = sort(series, (a, b) => a.date.localeCompare(b.date));
  if (granularity === "day") {
    return ordered.map((row) => ({ ...row, date: row.date.slice(0, 10) }));
  }
  const byMonth = new Map<string, TrafficTrendPoint[]>();
  for (const row of ordered) {
    const month = row.date.slice(0, 7);
    const list = byMonth.get(month) ?? [];
    list.push(row);
    byMonth.set(month, list);
  }
  return [...byMonth.entries()].map(([month, rows]) => ({
    date: month,
    organic: sumNullable(rows.map((r) => r.organic)),
    paid: sumNullable(rows.map((r) => r.paid)),
    branded: sumNullable(rows.map((r) => r.branded)),
  }));
}

/**
 * Linhas históricas de tráfego orgânico, pago e com marca com anotações
 * disponíveis e distinção explícita entre ausência (lacuna) e zero.
 */
export function TrendsTrafficLines({
  series,
  annotations = [],
  granularity = "day",
  hiddenSeries,
  onToggleSeries,
  showAnnotations: showAnnotationsProp,
  onShowAnnotationsChange,
}: {
  series: ReadonlyArray<TrafficTrendPoint>;
  annotations?: ReadonlyArray<TrendAnnotation>;
  granularity?: TrendGranularity;
  hiddenSeries?: ReadonlySet<string>;
  onToggleSeries?: (key: string) => void;
  showAnnotations?: boolean;
  onShowAnnotationsChange?: (show: boolean) => void;
}) {
  const { hidden, toggle } = useToggleSet(hiddenSeries, onToggleSeries);
  const [internalShowAnnotations, setInternalShowAnnotations] = useState(true);
  const showAnnotations = showAnnotationsProp ?? internalShowAnnotations;
  const setShowAnnotations =
    onShowAnnotationsChange ?? setInternalShowAnnotations;

  if (series.length === 0) {
    return (
      <EmptyTrendCard
        title="Tráfego"
        message="Sem dados de tráfego orgânico, pago e com marca no período."
      />
    );
  }

  const data = aggregateTrafficByGranularity(series, granularity);
  const annotationsByBucket = indexAnnotations(annotations, granularity);
  const bucketKeys = new Set(data.map((row) => row.date));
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

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Tráfego</h3>
        <AnnotationsControl
          annotations={annotations}
          show={showAnnotations}
          onToggle={setShowAnnotations}
        />
      </div>

      <LegendToggleGroup
        label="Séries de tráfego"
        items={TRAFFIC_SERIES}
        hidden={hidden}
        onToggle={toggle}
      />

      <ChartContainer
        config={toChartConfig(TRAFFIC_SERIES)}
        className="h-56"
        aria-label="Linhas históricas de tráfego orgânico, pago e com marca"
      >
        <LineChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <ChartGrid />
          <ChartXAxis
            dataKey="date"
            tickFormatter={(value: string) =>
              formatBucketTick(value, granularity)
            }
          />
          <ChartYAxis
            allowDecimals={false}
            tickFormatter={formatCompactAxis}
            width={48}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(label) => {
                  const key = typeof label === "string" ? label : String(label);
                  const notes = showAnnotations
                    ? annotationsByBucket.get(key)
                    : undefined;
                  const base = formatBucketFull(key, granularity);
                  return notes?.length
                    ? `${base} · ${notes.map((n) => n.label).join(" | ")}`
                    : base;
                }}
              />
            }
          />
          {renderAnnotationLines(referenceBuckets)}
          {TRAFFIC_SERIES.filter((s) => !hidden.has(s.key)).map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stroke={`var(--color-${s.key})`}
              strokeWidth={2}
              dot={data.length <= 31 ? { r: 2 } : false}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ChartContainer>

      {showAnnotations ? (
        <AnnotationsList
          annotations={visibleAnnotations}
          granularity={granularity}
        />
      ) : null}

      <table className="sr-only">
        <caption>
          Tráfego orgânico, pago e com marca por{" "}
          {granularity === "month" ? "mês" : "dia"}
        </caption>
        <thead>
          <tr>
            <th scope="col">Data</th>
            {TRAFFIC_SERIES.map((s) => (
              <th key={s.key} scope="col">
                {s.label}
              </th>
            ))}
            <th scope="col">Anotações</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => {
            const notes = annotationsByBucket.get(row.date) ?? [];
            return (
              <tr key={row.date}>
                <td>{formatBucketFull(row.date, granularity)}</td>
                <td>{formatNullableCount(row.organic)}</td>
                <td>{formatNullableCount(row.paid)}</td>
                <td>{formatNullableCount(row.branded)}</td>
                <td>
                  {notes.length
                    ? notes.map((n) => n.label).join("; ")
                    : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
