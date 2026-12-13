import { sort } from "remeda";
import type {
  CompetitorSeriesChange,
  CompetitorSeriesSource,
  CompetitorSeriesStatus,
} from "@/types/schemas/competitorHistory";

export type SeriesPoint = {
  domain: string;
  keyword: string;
  normalizedKeyword: string;
  status: CompetitorSeriesStatus;
  position: number | null;
  url: string | null;
  source: CompetitorSeriesSource;
};

function pointKey(point: SeriesPoint) {
  return `${point.domain}\u0000${point.normalizedKeyword}`;
}

function normalizeComparableUrl(url: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim().replace(/#.*$/, "");
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return trimmed.replace(/\/+$/, "").toLowerCase();
  }
}

function classifyChange(
  before: SeriesPoint | undefined,
  after: SeriesPoint | undefined,
): CompetitorSeriesChange["kind"] | null {
  if (
    before?.status === "collection_failed" ||
    after?.status === "collection_failed"
  ) {
    return "collection_failed";
  }
  if (before && !after) return "collection_failed";
  if (!before) return after?.status === "ranked" ? "unknown" : null;
  if (!after) return null;

  if (before.status === "ranked" && after.status === "not_ranked") {
    return "exited";
  }
  if (before.status === "not_ranked" && after.status === "ranked") {
    return "entered";
  }
  if (before.status === "ranked" && after.status === "ranked") {
    const fromUrl = normalizeComparableUrl(before.url);
    const toUrl = normalizeComparableUrl(after.url);
    if (fromUrl !== null && toUrl !== null && fromUrl !== toUrl) {
      return "url_changed";
    }
    if (before.position !== after.position) return "moved";
  }
  return null;
}

/**
 * Compares two collection dates.
 * - `exited` requires a complete collection (`not_ranked`) on `toDate`.
 * - `collection_failed` covers failed/incomplete collections on either date and
 *   previously observed series missing on `toDate` (never misreported as exit).
 * - `unknown` covers ranked points on `toDate` with no baseline on `fromDate`.
 * - Unchanged series are omitted.
 */
export function diffSeriesPoints(
  from: SeriesPoint[],
  to: SeriesPoint[],
): CompetitorSeriesChange[] {
  const fromByKey = new Map(from.map((p) => [pointKey(p), p]));
  const toByKey = new Map(to.map((p) => [pointKey(p), p]));
  const changes: CompetitorSeriesChange[] = [];

  for (const key of new Set([...fromByKey.keys(), ...toByKey.keys()])) {
    const before = fromByKey.get(key);
    const after = toByKey.get(key);
    const ref = after ?? before;
    if (!ref) continue;

    const kind = classifyChange(before, after);
    if (!kind) continue;

    const fromPosition = before?.position ?? null;
    const toPosition = after?.position ?? null;
    changes.push({
      domain: ref.domain,
      keyword: ref.keyword,
      kind,
      fromStatus: before?.status ?? null,
      toStatus: after?.status ?? null,
      fromPosition,
      toPosition,
      positionDelta:
        fromPosition !== null && toPosition !== null
          ? toPosition - fromPosition
          : null,
      fromUrl: before?.url ?? null,
      toUrl: after?.url ?? null,
      fromSource: before?.source ?? null,
      toSource: after?.source ?? null,
      source: ref.source,
    });
  }

  return sort(
    changes,
    (a, b) =>
      a.domain.localeCompare(b.domain) || a.keyword.localeCompare(b.keyword),
  );
}
