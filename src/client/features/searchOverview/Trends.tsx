import { useState } from "react";
import { Area, ComposedChart, Line } from "recharts";
import {
  ChartGrid,
  ChartXAxis,
  ChartYAxis,
} from "@/client/components/ChartAxes";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Badge } from "@/client/components/ui/badge";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/client/components/ui/chart";
import {
  AGGREGATED_BANDS,
  GRANULAR_BANDS,
  mergeRankSeries,
  OVERLAPPING_SERIES,
  type BandKey,
  type RankBandMode,
  type RankBandTrendPoint,
  type SerpFeatureTrendPoint,
} from "./TrendsRankModel";
import {
  AnnotationsControl,
  AnnotationsList,
  EmptyTrendCard,
  formatBucketFull,
  formatBucketTick,
  formatCompactAxis,
  formatNullableCount,
  LegendToggleGroup,
  renderAnnotationLines,
  resolveVisibleAnnotations,
  toChartConfig,
  useToggleSet,
  type SeriesMeta,
  type TrendAnnotation,
  type TrendGranularity,
} from "./TrendsShared";

export { TrendsAiLines } from "./TrendsAi";
export {
  TrendsTrafficLines,
  type TrafficTrendPoint,
} from "./TrendsTraffic";
export type {
  RankBandMode,
  RankBandTrendPoint,
  SerpFeatureTrendPoint,
} from "./TrendsRankModel";
export type { TrendAnnotation, TrendGranularity } from "./TrendsShared";

const MODE_OPTIONS: Array<{
  value: RankBandMode;
  icon: null;
  label: string;
}> = [
  { value: "organic", icon: null, label: "Orgânicos" },
  { value: "paid", icon: null, label: "Pago" },
];

/**
 * Áreas empilhadas de palavras-chave por faixa exclusiva (Top 3, 4–10, 11–20,
 * 21–50 e 51–100 ou 21+ consolidado), alternância Orgânicos/Pago, respeito à
 * profundidade rastreada e séries sobrepostas independentes (AI Overviews e
 * recursos de SERP sem empilhamento).
 */
export function TrendsRankBands({
  series,
  paidSeries,
  serpFeaturesSeries,
  serpDepth,
  mode: modeProp,
  onModeChange,
  granularity = "day",
  annotations = [],
  hiddenSeries,
  onToggleSeries,
  showAnnotations: showAnnotationsProp,
  onShowAnnotationsChange,
}: {
  series: ReadonlyArray<RankBandTrendPoint>;
  paidSeries?: ReadonlyArray<RankBandTrendPoint>;
  serpFeaturesSeries?: ReadonlyArray<SerpFeatureTrendPoint>;
  serpDepth?: number;
  mode?: RankBandMode;
  onModeChange?: (mode: RankBandMode) => void;
  granularity?: TrendGranularity;
  annotations?: ReadonlyArray<TrendAnnotation>;
  hiddenSeries?: ReadonlySet<string>;
  onToggleSeries?: (key: string) => void;
  showAnnotations?: boolean;
  onShowAnnotationsChange?: (show: boolean) => void;
}) {
  const [internalMode, setInternalMode] = useState<RankBandMode>("organic");
  const mode = modeProp ?? internalMode;
  const setMode = onModeChange ?? setInternalMode;

  const [internalShowAnnotations, setInternalShowAnnotations] = useState(true);
  const showAnnotations = showAnnotationsProp ?? internalShowAnnotations;
  const setShowAnnotations =
    onShowAnnotationsChange ?? setInternalShowAnnotations;

  const { hidden, toggle } = useToggleSet(hiddenSeries, onToggleSeries);
  const activeInput = mode === "paid" ? (paidSeries ?? []) : series;

  const modeToggle = (
    <SegmentedToggle
      showLabels
      items={MODE_OPTIONS}
      value={mode}
      onChange={setMode}
    />
  );

  if (activeInput.length === 0) {
    return (
      <EmptyTrendCard
        title="Palavras-chave"
        headerAction={modeToggle}
        message={
          mode === "paid"
            ? "Sem dados de palavras-chave pagas no período."
            : "Sem leituras de posição no período."
        }
      />
    );
  }

  const hasGranular = activeInput.some(
    (row) => row.top21to50 !== undefined || row.top51to100 !== undefined,
  );
  const bandDefs = hasGranular ? GRANULAR_BANDS : AGGREGATED_BANDS;
  const data = mergeRankSeries(
    activeInput,
    mode === "organic" ? serpFeaturesSeries : undefined,
    granularity,
    serpDepth,
  );

  const bandItems: Array<SeriesMeta & { key: BandKey }> = bandDefs.map(
    (band) => {
      const outOfDepth = serpDepth !== undefined && band.minRank > serpDepth;
      return {
        key: band.key,
        label: band.label,
        color: band.color,
        disabled: outOfDepth,
        disabledReason: outOfDepth
          ? `Fora da profundidade rastreada (top ${serpDepth})`
          : undefined,
      };
    },
  );

  const hasAiOverviewData = data.some((row) => row.aiOverview !== null);
  const hasSerpFeaturesData = data.some((row) => row.serpFeatures !== null);
  const overlappingItems: SeriesMeta[] = OVERLAPPING_SERIES.map((item) => {
    const hasData =
      item.key === "aiOverview" ? hasAiOverviewData : hasSerpFeaturesData;
    return {
      ...item,
      disabled: !hasData,
      disabledReason: hasData
        ? undefined
        : "Sem leitura de recursos sobrepostos nesta fonte",
    };
  });

  const { annotationsByBucket, visibleAnnotations, referenceBuckets } =
    resolveVisibleAnnotations(
      annotations,
      new Set(data.map((row) => row.date)),
      granularity,
      showAnnotations,
    );
  const latestNotChecked = data[data.length - 1]?.notChecked ?? null;

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-medium">Palavras-chave</h3>
          {serpDepth !== undefined ? (
            <Badge variant="soft">Top {serpDepth}</Badge>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {modeToggle}
          {annotations.length > 0 ? (
            <AnnotationsControl
              annotations={annotations}
              show={showAnnotations}
              onToggle={setShowAnnotations}
            />
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        <LegendToggleGroup
          label="Faixas exclusivas:"
          items={bandItems}
          hidden={hidden}
          onToggle={toggle}
        />
        <LegendToggleGroup
          label="Recursos sobrepostos (independentes):"
          items={overlappingItems}
          hidden={hidden}
          onToggle={toggle}
        />
      </div>

      <ChartContainer
        config={toChartConfig([...bandItems, ...overlappingItems])}
        className="h-60"
        aria-label="Áreas empilhadas por faixa exclusiva de posição e séries independentes de recursos de SERP"
      >
        <ComposedChart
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
          <ChartYAxis allowDecimals={false} tickFormatter={formatCompactAxis} />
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
          {bandItems
            .filter((item) => !item.disabled && !hidden.has(item.key))
            .map((item) => (
              <Area
                key={item.key}
                type="monotone"
                dataKey={item.key}
                stackId="bands"
                stroke={`var(--color-${item.key})`}
                fill={`var(--color-${item.key})`}
                fillOpacity={0.55}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          {overlappingItems
            .filter((item) => !item.disabled && !hidden.has(item.key))
            .map((item) => (
              <Line
                key={item.key}
                type="monotone"
                dataKey={item.key}
                stroke={`var(--color-${item.key})`}
                strokeWidth={2}
                strokeDasharray="4 2"
                dot={data.length <= 31 ? { r: 2 } : false}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
        </ComposedChart>
      </ChartContainer>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {hasGranular
            ? "Faixas exclusivas até a profundidade rastreada."
            : "Faixas 21–50 e 51–100 consolidadas como 21+ na série atual."}
        </span>
        {latestNotChecked !== null && latestNotChecked > 0 ? (
          <span>
            Sem leitura na última coleta: {formatNullableCount(latestNotChecked)}{" "}
            (não contadas como queda)
          </span>
        ) : null}
      </div>

      {showAnnotations ? (
        <AnnotationsList
          annotations={visibleAnnotations}
          granularity={granularity}
        />
      ) : null}

      <table className="sr-only">
        <caption>
          Palavras-chave ({mode === "paid" ? "Pago" : "Orgânicos"}) por faixa
          exclusiva e recursos sobrepostos independentes
        </caption>
        <thead>
          <tr>
            <th scope="col">Data</th>
            {bandItems.map((band) => (
              <th key={band.key} scope="col">
                {band.label}
              </th>
            ))}
            <th scope="col">Sem leitura</th>
            {overlappingItems.map((item) => (
              <th key={item.key} scope="col">
                {item.label}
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
                {bandItems.map((band) => (
                  <td key={band.key}>
                    {band.disabled ? "—" : formatNullableCount(row[band.key])}
                  </td>
                ))}
                <td>{formatNullableCount(row.notChecked)}</td>
                <td>{formatNullableCount(row.aiOverview)}</td>
                <td>{formatNullableCount(row.serpFeatures)}</td>
                <td>
                  {notes.length ? notes.map((n) => n.label).join("; ") : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
