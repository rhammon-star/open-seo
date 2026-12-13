import { Bar, BarChart } from "recharts";
import {
  ChartGrid,
  ChartXAxis,
  ChartYAxis,
} from "@/client/components/ChartAxes";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/client/components/ui/chart";
import {
  COMPETITOR_CATEGORY_PLURAL_LABELS,
  formatCompetitorDate,
  type CompetitorChangeSummary,
} from "@/shared/competitorHistory";

const CHART_SERIES = [
  { key: "gain", color: "#16a34a" },
  { key: "loss", color: "#dc2626" },
  { key: "entered", color: "#2563eb" },
  { key: "exited", color: "#ea580c" },
  { key: "url_changed", color: "#7c3aed" },
  { key: "collection_failed", color: "#64748b" },
] as const;

const CHART_CONFIG: ChartConfig = Object.fromEntries(
  CHART_SERIES.map((series) => [
    series.key,
    {
      label: COMPETITOR_CATEGORY_PLURAL_LABELS[series.key],
      color: series.color,
    },
  ]),
);

export function CompetitorEvolutionChart({
  summary,
  fromDate,
  toDate,
}: {
  summary: CompetitorChangeSummary;
  fromDate: string;
  toDate: string;
}) {
  if (summary.byDomain.length === 0) {
    return (
      <div
        role="region"
        aria-label="Gráfico de evolução dos concorrentes"
        className="flex h-40 items-center justify-center rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground"
      >
        Nenhuma alteração registrada entre {formatCompetitorDate(fromDate)} e{" "}
        {formatCompetitorDate(toDate)} para os filtros selecionados.
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label={`Gráfico de evolução por domínio entre ${formatCompetitorDate(fromDate)} e ${formatCompetitorDate(toDate)}`}
      className="space-y-2 rounded-lg border border-border p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          Movimentações por domínio ({formatCompetitorDate(fromDate)} →{" "}
          {formatCompetitorDate(toDate)})
        </span>
        <span>Total de eventos filtrados: {summary.total}</span>
      </div>

      <p className="sr-only">
        Resumo no gráfico: {summary.counts.gain} ganhos, {summary.counts.loss}{" "}
        perdas, {summary.counts.entered} entradas, {summary.counts.exited}{" "}
        saídas confirmadas, {summary.counts.url_changed} trocas de URL e{" "}
        {summary.counts.collection_failed} falhas de coleta.
      </p>

      <ChartContainer config={CHART_CONFIG} className="h-64 w-full">
        <BarChart
          data={summary.byDomain}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <ChartGrid />
          <ChartXAxis dataKey="domain" minTickGap={16} />
          <ChartYAxis allowDecimals={false} width={36} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent />} />
          {CHART_SERIES.map((series) => (
            <Bar
              key={series.key}
              dataKey={series.key}
              fill={`var(--color-${series.key})`}
              radius={[2, 2, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ChartContainer>
    </div>
  );
}
