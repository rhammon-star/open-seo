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
import type { SearchOverview } from "@/types/schemas/searchOverview";
import {
  AnnotationsControl,
  EmptyTrendCard,
  formatBucketFull,
  formatBucketTick,
  indexAnnotations,
  LegendToggleGroup,
  ptNumber,
  renderAnnotationLines,
  toChartConfig,
  useToggleSet,
  type SeriesMeta,
  type TrendAnnotation,
  type TrendGranularity,
} from "./TrendsShared";

const AI_SERIES: ReadonlyArray<
  SeriesMeta & { yAxisId: "count" | "percent" }
> = [
  {
    key: "answers",
    label: "Respostas de IA",
    color: "var(--chart-1)",
    yAxisId: "count",
  },
  {
    key: "mentions",
    label: "Menções à marca",
    color: "var(--chart-2)",
    yAxisId: "count",
  },
  {
    key: "visibility",
    label: "Visibilidade (%)",
    color: "#8b5cf6",
    yAxisId: "percent",
  },
];

export function aggregateAiByGranularity(
  series: SearchOverview["series"]["aiVisibility"],
  granularity: TrendGranularity,
) {
  const ordered = sort(series, (a, b) => a.date.localeCompare(b.date));
  if (granularity === "day") {
    return ordered.map((row) => ({ ...row, date: row.date.slice(0, 10) }));
  }
  const byMonth = new Map<string, typeof ordered>();
  for (const row of ordered) {
    const month = row.date.slice(0, 7);
    const list = byMonth.get(month) ?? [];
    list.push(row);
    byMonth.set(month, list);
  }
  return [...byMonth.entries()].map(([month, rows]) => {
    const answers = rows.reduce((sum, r) => sum + r.answers, 0);
    const mentions = rows.reduce((sum, r) => sum + r.mentions, 0);
    return {
      date: month,
      answers,
      mentions,
      visibility:
        answers > 0 ? Math.round((mentions / answers) * 1000) / 10 : null,
    };
  });
}

/** Linhas de respostas de IA, menções e visibilidade. Dia sem coleta fica ausente, não vira zero. */
export function TrendsAiLines({
  series,
  annotations = [],
  granularity = "day",
  hiddenSeries,
  onToggleSeries,
  showAnnotations: showAnnotationsProp,
  onShowAnnotationsChange,
}: {
  series: SearchOverview["series"]["aiVisibility"];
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
        title="Visibilidade em IA ao longo do tempo"
        message="Sem coletas de IA no período."
      />
    );
  }

  const data = aggregateAiByGranularity(series, granularity);
  const annotationsByBucket = indexAnnotations(annotations, granularity);
  const bucketKeys = new Set(data.map((row) => row.date));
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
        <h3 className="text-sm font-medium">
          Visibilidade em IA ao longo do tempo
        </h3>
        {annotations.length > 0 ? (
          <AnnotationsControl
            annotations={annotations}
            show={showAnnotations}
            onToggle={setShowAnnotations}
          />
        ) : null}
      </div>

      <LegendToggleGroup
        label="Séries de IA"
        items={AI_SERIES}
        hidden={hidden}
        onToggle={toggle}
      />

      <ChartContainer
        config={toChartConfig(AI_SERIES)}
        className="h-56"
        aria-label="Respostas de IA, menções à marca e visibilidade ao longo do tempo"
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
          <ChartYAxis yAxisId="count" allowDecimals={false} width={40} />
          <ChartYAxis
            yAxisId="percent"
            orientation="right"
            domain={[0, 100]}
            tickFormatter={(value: number) => `${value}%`}
            width={40}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(label) =>
                  formatBucketFull(
                    typeof label === "string" ? label : String(label),
                    granularity,
                  )
                }
                valueFormatter={(value, item) => {
                  const num =
                    typeof value === "number" ? value : Number(value);
                  if (!Number.isFinite(num)) return String(value);
                  return item.dataKey === "visibility"
                    ? `${ptNumber.format(num)}%`
                    : ptNumber.format(num);
                }}
              />
            }
          />
          {renderAnnotationLines(referenceBuckets)}
          {AI_SERIES.filter((s) => !hidden.has(s.key)).map((s) => (
            <Line
              key={s.key}
              yAxisId={s.yAxisId}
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

      <table className="sr-only">
        <caption>Respostas de IA, menções e visibilidade por período</caption>
        <thead>
          <tr>
            <th scope="col">Data</th>
            <th scope="col">Respostas</th>
            <th scope="col">Menções</th>
            <th scope="col">Visibilidade</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.date}>
              <td>{formatBucketFull(row.date, granularity)}</td>
              <td>{ptNumber.format(row.answers)}</td>
              <td>{ptNumber.format(row.mentions)}</td>
              <td>
                {row.visibility === null
                  ? "—"
                  : `${ptNumber.format(row.visibility)}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
