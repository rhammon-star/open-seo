import { resolveDateRange } from "@/server/features/gsc/searchAnalytics";
import { GscService } from "@/server/features/gsc/services/GscService";
import { ProjectNonCommercialPathRepository } from "@/server/features/projects/repositories/ProjectNonCommercialPathRepository";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import { matchesNonCommercialPath } from "@/shared/nonCommercialPaths";
import type {
  CtrCurveInput,
  CtrCurvePoint,
  CtrCurveReport,
  CtrCurveUnderperformer,
} from "@/types/schemas/ctrCurve";

const GSC_COUNTRY = "bra";
const MAX_POSITION = 20;
const MIN_PAGE_IMPRESSIONS = 50;
/** A page is "well below" when it earns under 60% of the expected CTR. */
const BELOW_RATIO = 0.6;
const MIN_OWN_BUCKET_IMPRESSIONS = 100;
const MAX_ROWS = 50;

/**
 * Reference organic CTR by position (1-20), approximated from public
 * large-sample studies of Google desktop and mobile results (Backlinko 2023,
 * Advanced Web Ranking). Replace with the site's own curve via `curve: "own"`.
 */
const REFERENCE_CTR: readonly number[] = [
  0.276, 0.158, 0.11, 0.084, 0.063, 0.049, 0.039, 0.033, 0.027, 0.024, 0.018,
  0.015, 0.013, 0.011, 0.01, 0.009, 0.008, 0.007, 0.006, 0.005,
];

const bucketOf = (position: number) =>
  Math.min(MAX_POSITION, Math.max(1, Math.round(position)));

/** Brand terms: the project name and the first label of its domain. */
function brandTerms(name: string | null, domain: string | null) {
  const label = domain?.replace(/^www\./, "").split(".")[0];
  return [name, label]
    .map((term) => term?.toLowerCase().trim() ?? "")
    .filter((term) => term.length >= 3);
}

async function loadRows(projectId: string) {
  const { startDate, endDate } = resolveDateRange({
    dateRange: "last_28_days",
  });
  try {
    const result = await GscService.getPerformance({
      projectId,
      dimensions: ["query", "page"],
      startDate,
      endDate,
      filters: [
        { dimension: "country", operator: "equals", expression: GSC_COUNTRY },
      ],
      rowLimit: 5000,
      type: "web",
      dataState: "all",
    });
    return { status: "ready" as const, rows: result.rows };
  } catch (error) {
    return {
      status:
        error instanceof GscNotConnectedError
          ? ("not_connected" as const)
          : ("unavailable" as const),
      rows: [] as GscSearchAnalyticsRow[],
    };
  }
}

function emptyReport(
  status: CtrCurveReport["status"],
  curve: CtrCurveInput["curve"],
): CtrCurveReport {
  return {
    status,
    curve,
    summary: { queries: 0, impressions: 0, clicks: 0, ctr: null },
    points: [],
    underperformers: [],
  };
}

/**
 * Real CTR per position (impression-weighted) against a reference or own
 * curve, plus pages earning far less than expected for where they rank.
 */
async function getReport(input: {
  projectId: string;
  projectName: string | null;
  domain: string | null;
  curve: CtrCurveInput["curve"];
}): Promise<CtrCurveReport> {
  const [gsc, nonCommercial] = await Promise.all([
    loadRows(input.projectId),
    ProjectNonCommercialPathRepository.list(input.projectId),
  ]);
  if (gsc.status !== "ready") return emptyReport(gsc.status, input.curve);

  const brand = brandTerms(input.projectName, input.domain);
  const rows = gsc.rows.filter((row) => {
    const query = row.keys?.[0]?.toLowerCase();
    return query && !brand.some((term) => query.includes(term));
  });

  const buckets = Array.from({ length: MAX_POSITION }, () => ({
    impressions: 0,
    clicks: 0,
  }));
  const queries = new Set<string>();
  const pages = new Map<
    string,
    {
      impressions: number;
      clicks: number;
      weighted: number;
      topQuery: string;
      topImpressions: number;
    }
  >();
  let impressions = 0;
  let clicks = 0;
  for (const row of rows) {
    const [query, page] = row.keys ?? [];
    if (!query || row.impressions <= 0) continue;
    queries.add(query);
    impressions += row.impressions;
    clicks += row.clicks;
    const bucket = buckets[bucketOf(row.position) - 1];
    if (bucket) {
      bucket.impressions += row.impressions;
      bucket.clicks += row.clicks;
    }
    if (!page) continue;
    const entry = pages.get(page) ?? {
      impressions: 0,
      clicks: 0,
      weighted: 0,
      topQuery: query,
      topImpressions: 0,
    };
    entry.impressions += row.impressions;
    entry.clicks += row.clicks;
    entry.weighted += row.position * row.impressions;
    if (row.impressions > entry.topImpressions) {
      entry.topQuery = query;
      entry.topImpressions = row.impressions;
    }
    pages.set(page, entry);
  }

  const expectedAt = (position: number) => {
    const index = bucketOf(position) - 1;
    const bucket = buckets[index];
    if (
      input.curve === "own" &&
      bucket &&
      bucket.impressions >= MIN_OWN_BUCKET_IMPRESSIONS
    )
      return bucket.clicks / bucket.impressions;
    return REFERENCE_CTR[index] ?? 0;
  };

  const points: CtrCurvePoint[] = buckets.map((bucket, index) => ({
    position: index + 1,
    impressions: bucket.impressions,
    clicks: bucket.clicks,
    ctr: bucket.impressions ? bucket.clicks / bucket.impressions : null,
    expected: expectedAt(index + 1),
  }));

  const underperformers: CtrCurveUnderperformer[] = [];
  for (const [url, page] of pages) {
    if (page.impressions < MIN_PAGE_IMPRESSIONS) continue;
    const position = page.weighted / page.impressions;
    if (position > MAX_POSITION + 0.5) continue;
    const ctr = page.clicks / page.impressions;
    const expectedCtr = expectedAt(position);
    if (ctr >= expectedCtr * BELOW_RATIO) continue;
    underperformers.push({
      url,
      topQuery: page.topQuery,
      position: Math.round(position * 10) / 10,
      impressions: page.impressions,
      clicks: page.clicks,
      ctr,
      expectedCtr,
      lostClicks: Math.max(0, page.impressions * (expectedCtr - ctr)),
      nonCommercial: matchesNonCommercialPath(url, nonCommercial),
    });
  }
  underperformers.sort((a, b) => b.lostClicks - a.lostClicks);

  return {
    status: "ready",
    curve: input.curve,
    summary: {
      queries: queries.size,
      impressions,
      clicks,
      ctr: impressions ? clicks / impressions : null,
    },
    points,
    underperformers: underperformers.slice(0, MAX_ROWS),
  };
}

export const CtrCurveService = { getReport } as const;
