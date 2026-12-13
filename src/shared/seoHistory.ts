import { sortBy } from "remeda";

/** Fontes de série que o histórico de SEO unifica. */
export type SeoHistorySourceKey = "gsc" | "rank" | "audit";

export type SeoHistorySourceStatus =
  | "available"
  | "no_data"
  | "not_connected"
  | "needs_filter"
  | "not_applicable";

export type SeoHistoryGap = { from: string; to: string; days: number };

export type SeoHistoryCoverage = {
  /** Primeira e última data com dado real (null quando não há nenhum). */
  firstDate: string | null;
  lastDate: string | null;
  daysWithData: number;
  daysInRange: number;
  /** Intervalos sem dado entre a primeira e a última data coletada. */
  gaps: SeoHistoryGap[];
  /** Dias do período anteriores à primeira coleta: nunca preenchidos com zero. */
  daysBeforeFirstData: number;
};

const DAY_MS = 86_400_000;

function toMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

export function addDays(date: string, days: number): string {
  return new Date(toMs(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetweenInclusive(start: string, end: string): number {
  return Math.max(0, Math.round((toMs(end) - toMs(start)) / DAY_MS) + 1);
}

/**
 * Cobertura real de uma fonte: datas coletadas, lacunas entre elas e o trecho
 * anterior à primeira coleta. Nada é preenchido com zero.
 */
export function buildCoverage(
  dates: Iterable<string>,
  range: { startDate: string; endDate: string },
): SeoHistoryCoverage {
  const unique = sortBy(
    [
      ...new Set(
        [...dates].filter((d) => d >= range.startDate && d <= range.endDate),
      ),
    ],
    (d) => d,
  );
  const daysInRange = daysBetweenInclusive(range.startDate, range.endDate);
  const first = unique[0] ?? null;
  const last = unique.at(-1) ?? null;
  const gaps: SeoHistoryGap[] = [];
  for (let i = 1; i < unique.length; i++) {
    const prev = unique[i - 1];
    const current = unique[i];
    if (prev === undefined || current === undefined) continue;
    const missing = daysBetweenInclusive(prev, current) - 2;
    if (missing > 0) {
      gaps.push({
        from: addDays(prev, 1),
        to: addDays(current, -1),
        days: missing,
      });
    }
  }
  return {
    firstDate: first,
    lastDate: last,
    daysWithData: unique.length,
    daysInRange,
    gaps,
    daysBeforeFirstData: first
      ? daysBetweenInclusive(range.startDate, first) - 1
      : 0,
  };
}

export type SeoHistoryRow = {
  date: string;
  gsc: {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  } | null;
  rank: { position: number | null; url: string | null } | null;
  audit: {
    statusCode: number | null;
    title: string | null;
    isIndexable: boolean;
    wordCount: number;
  } | null;
};

export type SeoHistorySource = {
  key: SeoHistorySourceKey;
  label: string;
  status: SeoHistorySourceStatus;
  note: string | null;
  coverage: SeoHistoryCoverage | null;
};
