import { buildCsv, type CsvValue } from "@/client/lib/csv";
import type {
  SearchOverviewGranularity,
  SearchOverviewPeriod,
  SearchOverviewSourceMode,
  SearchOverviewTab,
} from "@/types/schemas/dashboard";
import type { SearchOverview } from "@/types/schemas/searchOverview";
import {
  buildGrowthComparison,
  type GrowthDirection,
} from "./SearchOverviewModel";
import { aggregateAiByGranularity } from "./TrendsAi";
import { mergeRankSeries } from "./TrendsRankModel";

interface SearchOverviewCsvInput {
  overview: SearchOverview;
  tab: SearchOverviewTab;
  source: SearchOverviewSourceMode;
  period: SearchOverviewPeriod;
  granularity: SearchOverviewGranularity;
}

const DIRECTION_LABEL: Record<GrowthDirection, string> = {
  gain: "Ganhador",
  loss: "Perdedor",
  flat: "Estável",
  unavailable: "Sem base comparável",
};

const SOURCE_LABEL: Record<SearchOverviewSourceMode, string> = {
  ai: "Pesquisa com IA",
  google: "Pesquisa Google",
};

const GRANULARITY_LABEL: Record<SearchOverviewGranularity, string> = {
  day: "Dias",
  month: "Meses",
};

function periodFilterLabel(period: SearchOverviewPeriod): string {
  return period === "all" ? "Tempo total" : period;
}

function buildOverviewCsv(input: SearchOverviewCsvInput): string {
  const { overview, source, period, granularity } = input;
  const periodLabel = periodFilterLabel(period);
  const granularityLabel = GRANULARITY_LABEL[granularity];
  const sourceLabel = SOURCE_LABEL[source];

  if (source === "ai") {
    const series = aggregateAiByGranularity(
      overview.series.aiVisibility,
      granularity,
    );
    const headers = [
      "Seção",
      "Data / Item",
      "Respostas de IA",
      "Menções",
      "Visibilidade (%)",
      "Fonte",
      "Período",
      "Granularidade",
    ];
    const rows: CsvValue[][] = series.map((point) => [
      "Série IA",
      point.date,
      point.answers,
      point.mentions,
      point.visibility ?? "",
      sourceLabel,
      periodLabel,
      granularityLabel,
    ]);
    for (const domain of overview.citedSources.domains) {
      rows.push([
        "Fonte citada",
        domain.domain,
        domain.urls,
        domain.citations,
        "",
        sourceLabel,
        periodLabel,
        granularityLabel,
      ]);
    }
    return buildCsv(headers, rows);
  }

  const rankSeries = mergeRankSeries(
    overview.series.rankBands,
    undefined,
    granularity,
  );
  const headers = [
    "Seção",
    "Data",
    "Top 3 / Cliques",
    "4-10 / Impressões",
    "11-20 / CTR (%)",
    "21+ / Posição média (GSC)",
    "Sem leitura",
    "Fonte",
    "Período",
    "Granularidade",
  ];
  const rows: CsvValue[][] = rankSeries.map((point) => [
    "Faixas monitoradas",
    point.date,
    point.top3 ?? "",
    point.top4to10 ?? "",
    point.top11to20 ?? "",
    point.over20 ?? "",
    point.notChecked ?? "",
    sourceLabel,
    periodLabel,
    granularityLabel,
  ]);

  return buildCsv(headers, rows);
}

function buildGrowthCsv(input: SearchOverviewCsvInput): string {
  const { overview, source, period, granularity } = input;
  const growth = buildGrowthComparison(overview);
  const headers = [
    "Indicador",
    "Classificação",
    "Período anterior",
    "Período atual",
    "Variação",
    "Variação (%)",
    "Unidade",
    "Origem",
    "Janela anterior",
    "Janela atual",
    "Filtro fonte",
    "Período",
    "Granularidade",
  ];

  const prevWindow = `${overview.period.previousStartDate} a ${overview.period.previousEndDate}`;
  const currWindow = `${overview.period.startDate} a ${overview.period.endDate}`;

  const rows: CsvValue[][] = growth.all.map((row) => [
    row.indicator.label,
    DIRECTION_LABEL[row.direction],
    row.indicator.previous ?? "",
    row.indicator.value ?? "",
    row.indicator.change ?? "",
    row.relativePercent ?? "",
    row.indicator.unit,
    row.indicator.source,
    prevWindow,
    currWindow,
    SOURCE_LABEL[source],
    periodFilterLabel(period),
    GRANULARITY_LABEL[granularity],
  ]);

  return buildCsv(headers, rows);
}

/**
 * Generates a formula-safe CSV matching the active dashboard tab and filters.
 */
export function buildSearchOverviewCsv(input: SearchOverviewCsvInput): string {
  if (input.tab === "growth") return buildGrowthCsv(input);
  return buildOverviewCsv(input);
}

export function buildSearchOverviewCsvFilename(
  tab: SearchOverviewTab,
  source: SearchOverviewSourceMode,
  period: SearchOverviewPeriod,
  endDate: string,
): string {
  const tabSlug = tab === "growth" ? "crescimento" : "visao-geral";
  return `painel-${tabSlug}-${source}-${period.toLowerCase()}-${endDate}.csv`;
}
