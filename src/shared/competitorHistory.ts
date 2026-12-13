import { safeHttpUrl } from "@/shared/safe-url";
import type {
  CompetitorChangeDisplayCategory,
  CompetitorSeriesChange,
  CompetitorSeriesSource,
} from "@/types/schemas/competitorHistory";

export const COMPETITOR_DISPLAY_CATEGORIES: readonly CompetitorChangeDisplayCategory[] =
  [
    "gain",
    "loss",
    "entered",
    "exited",
    "url_changed",
    "collection_failed",
    "unknown",
  ] as const;

export const COMPETITOR_CATEGORY_LABELS: Record<
  CompetitorChangeDisplayCategory,
  string
> = {
  gain: "Ganho",
  loss: "Perda",
  entered: "Entrada",
  exited: "Saída confirmada",
  url_changed: "Troca de URL",
  collection_failed: "Falha de coleta",
  unknown: "Sem base anterior",
};

export const COMPETITOR_CATEGORY_PLURAL_LABELS: Record<
  CompetitorChangeDisplayCategory,
  string
> = {
  gain: "Ganhos",
  loss: "Perdas",
  entered: "Entradas",
  exited: "Saídas confirmadas",
  url_changed: "Trocas de URL",
  collection_failed: "Falhas de coleta",
  unknown: "Sem base anterior",
};

export const COMPETITOR_SOURCE_LABELS: Record<CompetitorSeriesSource, string> =
  {
    dataforseo_ranked_keywords: "DataForSEO",
    gsc: "GSC",
    rank_tracking: "Rastreamento",
    unknown: "Desconhecida",
  };

export type CompetitorCollectionState = "empty" | "single" | "ready";

export type CompetitorChangeSummary = {
  total: number;
  counts: Record<CompetitorChangeDisplayCategory, number>;
  byDomain: Array<{
    domain: string;
    gain: number;
    loss: number;
    entered: number;
    exited: number;
    url_changed: number;
    collection_failed: number;
    unknown: number;
    total: number;
  }>;
};

export function classifyCompetitorChange(
  change: CompetitorSeriesChange,
): CompetitorChangeDisplayCategory {
  if (change.kind === "moved") {
    if (change.positionDelta !== null && change.positionDelta < 0) {
      return "gain";
    }
    if (change.positionDelta !== null && change.positionDelta > 0) {
      return "loss";
    }
    return "unknown";
  }
  return change.kind;
}

export function getCompetitorCollectionState(
  dates: readonly string[],
): CompetitorCollectionState {
  if (dates.length === 0) return "empty";
  if (dates.length === 1) return "single";
  return "ready";
}

export function pickDefaultComparisonDates(
  dates: readonly string[],
): { fromDate: string; toDate: string } | null {
  if (dates.length < 2) return null;
  const fromDate = dates[dates.length - 2];
  const toDate = dates[dates.length - 1];
  if (!fromDate || !toDate) return null;
  return { fromDate, toDate };
}

export function filterCompetitorChanges(
  changes: readonly CompetitorSeriesChange[],
  filters: {
    category: CompetitorChangeDisplayCategory | "all";
    search: string;
  },
): CompetitorSeriesChange[] {
  const needle = filters.search.trim().toLowerCase();
  return changes.filter((change) => {
    if (
      filters.category !== "all" &&
      classifyCompetitorChange(change) !== filters.category
    ) {
      return false;
    }
    if (
      needle.length > 0 &&
      !change.keyword.toLowerCase().includes(needle) &&
      !change.domain.toLowerCase().includes(needle)
    ) {
      return false;
    }
    return true;
  });
}

function emptyCategoryCounts(): Record<CompetitorChangeDisplayCategory, number> {
  return {
    gain: 0,
    loss: 0,
    entered: 0,
    exited: 0,
    url_changed: 0,
    collection_failed: 0,
    unknown: 0,
  };
}

export function summarizeCompetitorChanges(
  changes: readonly CompetitorSeriesChange[],
): CompetitorChangeSummary {
  const counts = emptyCategoryCounts();
  const domainMap = new Map<
    string,
    Record<CompetitorChangeDisplayCategory, number> & { total: number }
  >();

  for (const change of changes) {
    const category = classifyCompetitorChange(change);
    counts[category] += 1;

    let entry = domainMap.get(change.domain);
    if (!entry) {
      entry = { ...emptyCategoryCounts(), total: 0 };
      domainMap.set(change.domain, entry);
    }
    entry[category] += 1;
    entry.total += 1;
  }

  return {
    total: changes.length,
    counts,
    byDomain: [...domainMap.entries()].map(([domain, stats]) => ({
      domain,
      ...stats,
    })),
  };
}

export function formatCompetitorDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

export function formatPositionDelta(change: CompetitorSeriesChange): string {
  if (change.positionDelta === null) return "—";
  if (change.positionDelta < 0) {
    return `+${Math.abs(change.positionDelta)} pos.`;
  }
  if (change.positionDelta > 0) {
    return `-${change.positionDelta} pos.`;
  }
  return "0 pos.";
}

export function formatCompactEvidenceUrl(
  rawUrl: string | null | undefined,
): { href: string; label: string } | null {
  const href = safeHttpUrl(rawUrl);
  if (!href) return null;
  try {
    const parsed = new URL(href);
    const pathAndQuery = `${parsed.pathname}${parsed.search}`;
    return {
      href,
      label: pathAndQuery === "/" ? parsed.hostname : pathAndQuery,
    };
  } catch {
    return { href, label: href };
  }
}
