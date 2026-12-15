import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Bar, ComposedChart, Line } from "recharts";
import {
  ChartGrid,
  ChartXAxis,
  ChartYAxis,
} from "@/client/components/ChartAxes";
import { CardShell } from "@/client/components/CardShell";
import { QueryState } from "@/client/components/QueryState";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { Button } from "@/client/components/ui/button";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/client/components/ui/chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { getGoogleAiSearchReport } from "@/serverFunctions/googleAiSearch";
import {
  Empty,
  GapTable,
  number,
  PagesTable,
  percent,
  SplitTable,
  type Report,
  type Split,
} from "@/client/features/googleAiSearch/GoogleAiSearchTables";
import {
  GOOGLE_AI_SEARCH_RANGES,
  type GoogleAiSearchRange,
} from "@/types/schemas/googleAiSearch";

const RANGE_LABELS: Record<GoogleAiSearchRange, string> = {
  last_7_days: "Últimos 7 dias",
  last_28_days: "Últimos 28 dias",
  last_3_months: "Últimos 3 meses",
};

const CHART_CONFIG: ChartConfig = {
  aiClicks: { label: "Cliques IA", color: "#7c3aed" },
  restClicks: { label: "Restante da busca", color: "#94a3b8" },
  aiShare: { label: "% IA", color: "#ea580c" },
};

/** Google's generative AI traffic (AI Overviews / AI Mode) from Search Console. */
export function GoogleAiSearchPage({ projectId }: { projectId: string }) {
  const [dateRange, setDateRange] =
    useState<GoogleAiSearchRange>("last_28_days");
  const query = useQuery({
    queryKey: ["googleAiSearch", projectId, dateRange],
    queryFn: () => getGoogleAiSearchReport({ data: { projectId, dateRange } }),
    placeholderData: keepPreviousData,
    retry: false,
  });

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">IA generativa do Google</h1>
          <p className="text-sm text-muted-foreground">
            Cliques e impressões vindos de AI Overviews e AI Mode, como o Search
            Console reporta. O Google não informa posição nem consultas desse
            tráfego (dados a partir de 18/05/2026).
          </p>
        </div>
        <Select
          items={GOOGLE_AI_SEARCH_RANGES.map((value) => ({
            value,
            label: RANGE_LABELS[value],
          }))}
          value={dateRange}
          onValueChange={(value) => {
            if (value) setDateRange(value);
          }}
        >
          <SelectTrigger className="w-44" aria-label="Período">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GOOGLE_AI_SEARCH_RANGES.map((value) => (
              <SelectItem key={value} value={value}>
                {RANGE_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <QueryState
        query={query}
        loading={<SkeletonTableRows rows={6} columns={6} />}
        errorFallback="Não foi possível carregar o relatório de IA do Google"
      >
        {(report) =>
          report.connected ? (
            <ReportView report={report} />
          ) : (
            <CardShell title="Search Console não conectado">
              <p className="mb-3 text-sm text-muted-foreground">
                Conecte uma propriedade do Search Console a este projeto para
                ver o tráfego de IA generativa.
              </p>
              <Button
                variant="outline"
                render={
                  <Link
                    to="/p/$projectId/search-performance"
                    params={{ projectId }}
                    search={{}}
                  />
                }
              >
                Conectar o Search Console
              </Button>
            </CardShell>
          )
        }
      </QueryState>
    </div>
  );
}

function ReportView({ report }: { report: Report }) {
  return (
    <>
      <SummaryCards totals={report.totals} prev={report.prevTotals} />
      <CardShell title="Cliques por dia: IA × restante da busca">
        <DailyChart daily={report.daily} />
      </CardShell>
      <CardShell title="Por página">
        <PagesTable pages={report.pages} />
      </CardShell>
      <CardShell title="Aparece na IA mas recebe pouco clique">
        {report.lowCtrInAi.length ? (
          <GapTable pages={report.lowCtrInAi} />
        ) : (
          <Empty>Nenhuma página com CTR de IA bem abaixo do restante.</Empty>
        )}
      </CardShell>
      <CardShell title="Por pasta">
        <SplitTable
          label="Pasta"
          rows={report.folders.map((f) => ({ ...f, key: f.folder }))}
        />
      </CardShell>
      <div className="grid gap-5 md:grid-cols-2">
        <CardShell title="Por país">
          <SplitTable label="País" rows={report.countries.slice(0, 15)} />
        </CardShell>
        <CardShell title="Por dispositivo">
          <SplitTable label="Dispositivo" rows={report.devices} />
        </CardShell>
      </div>
      <CardShell title="Páginas com tráfego e sem IA">
        {report.withoutAi.length ? (
          <PagesTable pages={report.withoutAi} />
        ) : (
          <Empty>Todas as páginas com cliques aparecem na IA.</Empty>
        )}
      </CardShell>
    </>
  );
}

function Delta({
  now,
  before,
  points,
}: {
  now: number;
  before: number;
  points?: boolean;
}) {
  if (points) {
    const diff = (now - before) * 100;
    return (
      <span className="text-xs text-muted-foreground">
        {diff >= 0 ? "+" : ""}
        {diff.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p.
      </span>
    );
  }
  if (before === 0) {
    return <span className="text-xs text-muted-foreground">sem base</span>;
  }
  const change = (now - before) / before;
  return (
    <span
      className={`text-xs ${change >= 0 ? "text-green-600" : "text-red-600"}`}
    >
      {change >= 0 ? "+" : ""}
      {percent(change)}
    </span>
  );
}

function SummaryCards({ totals, prev }: { totals: Split; prev: Split }) {
  const cards = [
    {
      label: "Cliques IA",
      value: number(totals.aiClicks),
      now: totals.aiClicks,
      before: prev.aiClicks,
    },
    {
      label: "Impressões IA",
      value: number(totals.aiImpressions),
      now: totals.aiImpressions,
      before: prev.aiImpressions,
    },
    {
      label: "CTR IA",
      value: percent(totals.aiCtr),
      now: totals.aiCtr,
      before: prev.aiCtr,
      points: true,
    },
    {
      label: "% dos cliques",
      value: percent(totals.aiClickShare),
      now: totals.aiClickShare,
      before: prev.aiClickShare,
      points: true,
    },
    {
      label: "% das impressões",
      value: percent(totals.aiImpressionShare),
      now: totals.aiImpressionShare,
      before: prev.aiImpressionShare,
      points: true,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {cards.map((card) => (
        <div key={card.label} className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground">{card.label}</p>
          <p className="text-lg font-semibold">{card.value}</p>
          <Delta now={card.now} before={card.before} points={card.points} />
        </div>
      ))}
    </div>
  );
}

function DailyChart({ daily }: { daily: Report["daily"] }) {
  if (!daily.length) return <Empty>Sem dados no período.</Empty>;
  const data = daily.map((day) => ({
    date: `${day.key.slice(8)}/${day.key.slice(5, 7)}`,
    aiClicks: day.aiClicks,
    restClicks: day.clicks - day.aiClicks,
    aiShare: Math.round(day.aiClickShare * 1000) / 10,
  }));
  return (
    <ChartContainer config={CHART_CONFIG} className="h-64 w-full">
      <ComposedChart
        data={data}
        margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
      >
        <ChartGrid />
        <ChartXAxis dataKey="date" />
        <ChartYAxis yAxisId="clicks" allowDecimals={false} />
        <ChartYAxis yAxisId="share" orientation="right" unit="%" width={40} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          yAxisId="clicks"
          dataKey="aiClicks"
          stackId="c"
          fill="var(--color-aiClicks)"
        />
        <Bar
          yAxisId="clicks"
          dataKey="restClicks"
          stackId="c"
          fill="var(--color-restClicks)"
        />
        <Line
          yAxisId="share"
          dataKey="aiShare"
          stroke="var(--color-aiShare)"
          dot={false}
          strokeWidth={2}
        />
      </ComposedChart>
    </ChartContainer>
  );
}
