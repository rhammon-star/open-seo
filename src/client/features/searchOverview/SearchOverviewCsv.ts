import { buildCsv, type CsvValue } from "@/client/lib/csv";
import type {
  SearchOverviewGranularity,
  SearchOverviewPeriod,
  SearchOverviewSourceMode,
  SearchOverviewTab,
} from "@/types/schemas/dashboard";
import type { SearchOverview } from "@/types/schemas/searchOverview";
import {
  buildCountryComparison,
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
  selectedCountries: ReadonlySet<string>;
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

function countryScopeLabel(selectedCountries: ReadonlySet<string>): string {
  if (selectedCountries.size === 0) return "Todos os países";
  return [...selectedCountries].join(", ");
}

function buildOverviewCsv(input: SearchOverviewCsvInput): string {
  const { overview, source, period, granularity, selectedCountries } = input;
  const scope = countryScopeLabel(selectedCountries);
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
      "Países filtrados",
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
      scope,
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
        scope,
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
    "Data / País",
    "Top 3 / Cliques",
    "4-10 / Impressões",
    "11-20 / CTR (%)",
    "21+ / Posição média (GSC)",
    "Sem leitura",
    "Fonte",
    "Período",
    "Granularidade",
    "Países filtrados",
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
    scope,
  ]);

  const compare = buildCountryComparison(overview, selectedCountries);
  const countryRows =
    selectedCountries.size > 0 ? compare.comparedRows : compare.allRows;
  for (const row of countryRows) {
    if (row.clicks === null && row.impressions === null) continue;
    rows.push([
      "País (Search Console)",
      `${row.code} - ${row.name}`,
      row.clicks ?? "",
      row.impressions ?? "",
      row.ctr ?? "",
      row.averagePosition ?? "",
      "",
      sourceLabel,
      periodLabel,
      granularityLabel,
      scope,
    ]);
  }
  return buildCsv(headers, rows);
}

function buildGrowthCsv(input: SearchOverviewCsvInput): string {
  const { overview, source, period, granularity, selectedCountries } = input;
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
    "Países filtrados",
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
    countryScopeLabel(selectedCountries),
  ]);

  return buildCsv(headers, rows);
}

function buildCountriesCsv(input: SearchOverviewCsvInput): string {
  const { overview, source, period, granularity, selectedCountries } = input;
  const comparison = buildCountryComparison(overview, selectedCountries);
  const headers = [
    "País",
    "Código",
    "Visibilidade em IA (%)",
    "Menções em IA",
    "Respostas de IA",
    "Cliques (GSC)",
    "Impressões (GSC)",
    "CTR (GSC %)",
    "Posição média (GSC)",
    "Participação de cliques (%)",
    "Filtro fonte",
    "Período",
    "Granularidade",
  ];

  const rows: CsvValue[][] = comparison.comparedRows.map((row) => [
    row.name,
    row.code,
    row.aiVisibility ?? "",
    row.aiMentions ?? "",
    row.aiAnswers ?? "",
    row.clicks ?? "",
    row.impressions ?? "",
    row.ctr ?? "",
    row.averagePosition ?? "",
    row.clickShare ?? "",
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
  if (input.tab === "countries") return buildCountriesCsv(input);
  return buildOverviewCsv(input);
}

export function buildSearchOverviewCsvFilename(
  tab: SearchOverviewTab,
  source: SearchOverviewSourceMode,
  period: SearchOverviewPeriod,
  endDate: string,
): string {
  const tabSlug =
    tab === "growth"
      ? "crescimento"
      : tab === "countries"
        ? "comparacao-paises"
        : "visao-geral";
  return `painel-${tabSlug}-${source}-${period.toLowerCase()}-${endDate}.csv`;
}
