import { sort } from "remeda";
import type { SeriesMeta, TrendGranularity } from "./TrendsShared";

export type RankBandMode = "organic" | "paid";

export type RankBandTrendPoint = {
  date: string;
  top3: number | null;
  top4to10: number | null;
  top11to20: number | null;
  top21to50?: number | null;
  top51to100?: number | null;
  over20?: number | null;
  notFound?: number | null;
  notChecked?: number | null;
  aiOverview?: number | null;
  serpFeatures?: number | null;
};

export type SerpFeatureTrendPoint = {
  date: string;
  aiOverview: number | null;
  serpFeatures: number | null;
};

export type BandKey =
  | "top3"
  | "top4to10"
  | "top11to20"
  | "top21to50"
  | "top51to100"
  | "over20";

export type BandDefinition = SeriesMeta & {
  key: BandKey;
  minRank: number;
};

// Classes exclusivas por faixa. "notChecked" nunca entra nas áreas empilhadas.
export const GRANULAR_BANDS: ReadonlyArray<BandDefinition> = [
  { key: "top3", label: "Top 3", color: "var(--chart-4)", minRank: 1 },
  { key: "top4to10", label: "4–10", color: "var(--primary)", minRank: 4 },
  { key: "top11to20", label: "11–20", color: "var(--chart-1)", minRank: 11 },
  { key: "top21to50", label: "21–50", color: "#6366f1", minRank: 21 },
  { key: "top51to100", label: "51–100", color: "#a5b4fc", minRank: 51 },
];

export const AGGREGATED_BANDS: ReadonlyArray<BandDefinition> = [
  { key: "top3", label: "Top 3", color: "var(--chart-4)", minRank: 1 },
  { key: "top4to10", label: "4–10", color: "var(--primary)", minRank: 4 },
  { key: "top11to20", label: "11–20", color: "var(--chart-1)", minRank: 11 },
  { key: "over20", label: "21+", color: "#6366f1", minRank: 21 },
];

export const OVERLAPPING_SERIES: ReadonlyArray<SeriesMeta> = [
  { key: "aiOverview", label: "Visão geral criada por IA", color: "#d946ef" },
  { key: "serpFeatures", label: "Outros recursos de SERP", color: "#22c55e" },
];

function latestByGranularity<T extends { date: string }>(
  rows: ReadonlyArray<T>,
  granularity: TrendGranularity,
): T[] {
  const ordered = sort(rows, (a, b) => a.date.localeCompare(b.date));
  if (granularity === "day") {
    return ordered.map((row) => ({ ...row, date: row.date.slice(0, 10) }));
  }
  const byMonth = new Map<string, T>();
  for (const row of ordered) {
    // Para contagem diária de palavras, usa a leitura mais recente do mês
    // em vez de somar os dias (evita multiplicar o total de palavras).
    byMonth.set(row.date.slice(0, 7), { ...row, date: row.date.slice(0, 7) });
  }
  return [...byMonth.values()];
}

export function mergeRankSeries(
  rows: ReadonlyArray<RankBandTrendPoint>,
  serpFeaturesSeries: ReadonlyArray<SerpFeatureTrendPoint> | undefined,
  granularity: TrendGranularity,
  serpDepth?: number,
) {
  const baseRows = latestByGranularity(rows, granularity);
  const featuresByBucket = new Map(
    latestByGranularity(serpFeaturesSeries ?? [], granularity).map((row) => [
      row.date,
      row,
    ]),
  );

  return baseRows.map((row) => {
    const extra = featuresByBucket.get(row.date);
    const outOfDepth = (minRank: number) =>
      serpDepth !== undefined && minRank > serpDepth;

    return {
      date: row.date,
      top3: outOfDepth(1) ? null : row.top3,
      top4to10: outOfDepth(4) ? null : row.top4to10,
      top11to20: outOfDepth(11) ? null : row.top11to20,
      top21to50: outOfDepth(21) ? null : (row.top21to50 ?? null),
      top51to100: outOfDepth(51) ? null : (row.top51to100 ?? null),
      over20: outOfDepth(21) ? null : (row.over20 ?? null),
      notChecked: row.notChecked ?? null,
      aiOverview: row.aiOverview ?? extra?.aiOverview ?? null,
      serpFeatures: row.serpFeatures ?? extra?.serpFeatures ?? null,
    };
  });
}
