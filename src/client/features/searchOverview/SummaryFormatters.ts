import { sort } from "remeda";
import { AI_ENGINE_LABELS, type AiEngine } from "@/shared/ai-visibility";
import type {
  SearchOverview,
  SearchOverviewCoverage,
  SearchOverviewCoverageStatus,
  SearchOverviewIndicator,
  SearchOverviewMeasure,
  SearchOverviewSource,
  SearchOverviewUnit,
} from "@/types/schemas/searchOverview";

const AI_KEYS = new Set(["ai_visibility", "ai_cited_urls"]);

const ENGINE_ORDER: Record<AiEngine, number> = {
  chatgpt: 0,
  google_ai_overview: 1,
  google_ai_mode: 2,
  gemini: 3,
  claude: 4,
  perplexity: 5,
};

const SEO_KEY_ORDER = [
  "monitored_position",
  "gsc_clicks",
  "ga4_organic_sessions",
  "referring_domains",
  "gsc_average_position",
  "gsc_impressions",
  "ranked_monitored_keywords",
  "backlinks",
] as const;

const SOURCE_LABEL: Record<SearchOverviewSource, string> = {
  ai_visibility: "Respostas de IA",
  rank_tracking: "Rank tracking",
  google_search_console: "Search Console",
  google_analytics: "Google Analytics",
  backlinks_snapshot: "Backlinks",
};

const MEASURE_LABEL: Record<SearchOverviewMeasure, string> = {
  estimate: "estimativa",
  clicks: "cliques",
  impressions: "impressões",
  sessions: "sessões",
  count: "contagem",
};

const COVERAGE_LABEL: Record<SearchOverviewCoverageStatus, string | null> = {
  complete: null,
  partial: "Cobertura parcial",
  missing: "Sem dados no período",
  not_connected: "Integração não conectada",
  error: "Erro ao ler a fonte",
};

export const numberFormat = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 1,
});

const compactFormat = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function engineDisplayLabel(engine: AiEngine) {
  return AI_ENGINE_LABELS[engine];
}

export function sortAiEngines(engines: SearchOverview["aiEngines"]) {
  return sort(
    engines,
    (a, b) =>
      (ENGINE_ORDER[a.engine] ?? 99) - (ENGINE_ORDER[b.engine] ?? 99) ||
      a.engine.localeCompare(b.engine),
  );
}

export function cardOf(overview: SearchOverview, key: string) {
  return overview.cards.find((card) => card.key === key) ?? null;
}

export function formatValue(
  value: number | null,
  unit: SearchOverviewUnit,
  compact = false,
) {
  if (value === null) return "Indisponível";
  const text =
    compact && Math.abs(value) >= 100_000
      ? compactFormat.format(value)
      : numberFormat.format(value);
  return unit === "percent" ? `${text}%` : text;
}

function formatDate(isoDate: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatPeriodRange(startDate: string, endDate: string) {
  return `${formatDate(startDate)}–${formatDate(endDate)}`;
}

export type ChangePresentation = {
  text: string;
  tone: "positive" | "negative" | "neutral";
};

export function formatChange(
  indicator: SearchOverviewIndicator,
): ChangePresentation {
  if (indicator.change === null || indicator.previous === null) {
    return { text: "Sem base comparável", tone: "neutral" };
  }

  const { change, previous, unit } = indicator;
  if (change === 0) {
    const suffix =
      unit === "percent" ? " p.p." : unit === "position" ? " posições" : "";
    return { text: `0${suffix} vs período anterior`, tone: "neutral" };
  }

  const sign = change > 0 ? "+" : "";
  if (unit === "position") {
    // For search rank, a lower numeric position is an improvement.
    return {
      text: `${sign}${numberFormat.format(change)} posições vs período anterior`,
      tone: change < 0 ? "positive" : "negative",
    };
  }

  if (unit === "percent") {
    return {
      text: `${sign}${numberFormat.format(change)} p.p. vs período anterior`,
      tone: change > 0 ? "positive" : "negative",
    };
  }

  const tone = change > 0 ? "positive" : "negative";
  if (previous > 0) {
    const pct = Math.round((change / previous) * 100);
    return {
      text: `${pct > 0 ? "+" : ""}${pct}% vs período anterior`,
      tone,
    };
  }

  return {
    text: `${sign}${numberFormat.format(change)} vs período anterior`,
    tone,
  };
}

export function sourceLine(indicator: SearchOverviewIndicator) {
  return [
    SOURCE_LABEL[indicator.source],
    MEASURE_LABEL[indicator.measure],
    indicator.asOf ? `até ${formatDate(indicator.asOf)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function explanationLine(indicator: SearchOverviewIndicator) {
  const { coverage } = indicator;
  const statusText =
    coverage.status === "partial" && coverage.expected !== null
      ? `Cobertura parcial (${coverage.observed}/${coverage.expected})`
      : COVERAGE_LABEL[coverage.status];
  return [
    statusText,
    coverage.note,
    indicator.unit === "position" ? "Menor posição é melhor." : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function tooltipDetails(indicator: SearchOverviewIndicator) {
  return [
    sourceLine(indicator),
    indicator.previous !== null
      ? `Período anterior: ${formatValue(indicator.previous, indicator.unit)}`
      : "Sem período anterior comparável.",
    explanationLine(indicator) || null,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Snapshot readings from the overview, shaped like cards for one tile style. */
export function snapshotIndicator(
  indicator: Pick<
    SearchOverviewIndicator,
    "key" | "label" | "value" | "unit" | "source" | "asOf" | "coverage"
  >,
): SearchOverviewIndicator {
  return { ...indicator, measure: "count", previous: null, change: null };
}

export function snapshotCoverage(
  observed: boolean,
  note: string | null,
): SearchOverviewCoverage {
  return {
    status: observed ? "complete" : "missing",
    observed: observed ? 1 : 0,
    expected: 1,
    note,
  };
}

export function buildSeoIndicators(
  overview: SearchOverview,
): SearchOverviewIndicator[] {
  const backlinks = overview.snapshots.backlinks;
  const positionBands = overview.snapshots.positionBands;
  const rankedCount = positionBands
    ? positionBands.bands.top3 +
      positionBands.bands.top4to10 +
      positionBands.bands.top11to20 +
      positionBands.bands.over20
    : null;

  const all: SearchOverviewIndicator[] = [
    ...overview.cards.filter((card) => !AI_KEYS.has(card.key)),
    snapshotIndicator({
      key: "ranked_monitored_keywords",
      label: "Palavras monitoradas ranqueadas",
      value: rankedCount,
      unit: "count",
      source: "rank_tracking",
      asOf: positionBands?.asOf ?? null,
      coverage: snapshotCoverage(
        positionBands !== null,
        positionBands
          ? `Última coleta (top 3: ${numberFormat.format(positionBands.bands.top3)}). Não verificadas não contam como queda.`
          : "Sem coleta de posições no período.",
      ),
    }),
    snapshotIndicator({
      key: "backlinks",
      label: "Backlinks",
      value: backlinks?.backlinks ?? null,
      unit: "count",
      source: "backlinks_snapshot",
      asOf: backlinks?.asOf ?? null,
      coverage: snapshotCoverage(
        backlinks !== null,
        "Última coleta de backlinks; leitura pontual sem série histórica.",
      ),
    }),
  ];

  const rankIndex = new Map<string, number>(
    SEO_KEY_ORDER.map((key, index) => [key, index]),
  );
  return sort(
    all,
    (a, b) => (rankIndex.get(a.key) ?? 99) - (rankIndex.get(b.key) ?? 99),
  );
}
