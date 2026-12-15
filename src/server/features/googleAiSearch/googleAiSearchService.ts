import { sortBy } from "remeda";
import { ProjectNonCommercialPathRepository } from "@/server/features/projects/repositories/ProjectNonCommercialPathRepository";
import {
  GscNotConnectedError,
  GscService,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import {
  resolveDateRange,
  type GscDimension,
} from "@/server/features/gsc/searchAnalytics";
import { previousPeriod } from "@/server/features/gsc/searchPerformanceReport";
import type {
  GscSearchAnalyticsRow,
  GscSearchScope,
} from "@/server/lib/gscClient";
import { matchesNonCommercialPath } from "@/shared/nonCommercialPaths";
import type { GoogleAiSearchRange } from "@/types/schemas/googleAiSearch";

// Search Console reports the generative AI slice (scope "generativeAi") from
// 2026-05-18 on, with clicks and impressions only: no position, no queries.
const PAGE_ROW_LIMIT = 5000;
const DAILY_ROW_LIMIT = 200;
const BREAKDOWN_ROW_LIMIT = 50;
const TABLE_LIMIT = 100;
// "Shows up in AI, gets few clicks": enough AI impressions to matter, a large
// share of the page's impressions, and an AI CTR clearly below the rest.
const GAP_MIN_AI_IMPRESSIONS = 50;
const GAP_MIN_AI_SHARE = 0.2;
const GAP_MIN_POINTS = 1;

type Metrics = { clicks: number; impressions: number };

type Split = {
  clicks: number;
  impressions: number;
  aiClicks: number;
  aiImpressions: number;
  /** AI clicks / clicks, 0..1. */
  aiClickShare: number;
  /** AI impressions / impressions, 0..1. */
  aiImpressionShare: number;
  /** 0..1 */
  aiCtr: number;
  /** CTR of everything outside the AI features, 0..1. */
  restCtr: number;
};

const mostClicked = <T extends { clicks: number }>(rows: T[]) =>
  sortBy(rows, [(row) => row.clicks, "desc"]);

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

/** AI is a subset of the overall numbers; Google's rounding can make the AI
 *  row slightly larger, so it is capped at the total. */
function split(total: Metrics, ai: Metrics): Split {
  const aiClicks = Math.min(ai.clicks, total.clicks);
  const aiImpressions = Math.min(ai.impressions, total.impressions);
  return {
    clicks: total.clicks,
    impressions: total.impressions,
    aiClicks,
    aiImpressions,
    aiClickShare: ratio(aiClicks, total.clicks),
    aiImpressionShare: ratio(aiImpressions, total.impressions),
    aiCtr: ratio(aiClicks, aiImpressions),
    restCtr: ratio(total.clicks - aiClicks, total.impressions - aiImpressions),
  };
}

function sum(rows: GscSearchAnalyticsRow[]): Metrics {
  let clicks = 0;
  let impressions = 0;
  for (const row of rows) {
    clicks += row.clicks;
    impressions += row.impressions;
  }
  return { clicks, impressions };
}

function byKey(rows: GscSearchAnalyticsRow[]) {
  const map = new Map<string, Metrics>();
  for (const row of rows) {
    const key = row.keys?.[0];
    if (key) map.set(key, { clicks: row.clicks, impressions: row.impressions });
  }
  return map;
}

/** Join overall and AI rows by their single dimension key. */
function joinRows(
  total: GscSearchAnalyticsRow[],
  ai: GscSearchAnalyticsRow[],
): Array<Split & { key: string }> {
  const aiByKey = byKey(ai);
  const empty = { clicks: 0, impressions: 0 };
  return [...byKey(total)].map(([key, metrics]) => ({
    key,
    ...split(metrics, aiByKey.get(key) ?? empty),
  }));
}

/** "/blog/post" -> "/blog/"; the home and root-level pages -> "/". */
function folderOf(url: string): string {
  try {
    const segments = new URL(url).pathname.split("/").filter(Boolean);
    return segments.length > 1 ? `/${segments[0]}/` : "/";
  } catch {
    return "/";
  }
}

function byFolder(pages: Array<Split & { key: string }>) {
  const folders = new Map<string, { total: Metrics; ai: Metrics }>();
  for (const page of pages) {
    const folder = folderOf(page.key);
    const entry = folders.get(folder) ?? {
      total: { clicks: 0, impressions: 0 },
      ai: { clicks: 0, impressions: 0 },
    };
    entry.total.clicks += page.clicks;
    entry.total.impressions += page.impressions;
    entry.ai.clicks += page.aiClicks;
    entry.ai.impressions += page.aiImpressions;
    folders.set(folder, entry);
  }
  return mostClicked(
    [...folders].map(([folder, { total, ai }]) => ({
      folder,
      ...split(total, ai),
    })),
  );
}

async function getReport(input: {
  projectId: string;
  dateRange: GoogleAiSearchRange;
}) {
  const { projectId } = input;
  const { startDate, endDate } = resolveDateRange({
    dateRange: input.dateRange,
  });
  const prev = previousPeriod(startDate, endDate);
  const query = (
    scope: GscSearchScope,
    dimension: GscDimension,
    rowLimit: number,
    range = { startDate, endDate },
  ) =>
    GscService.getPerformance({
      projectId,
      ...range,
      type: "web",
      scope,
      dimensions: [dimension],
      rowLimit,
    }).then((result) => result.rows);

  try {
    const [
      [daily, aiDaily, prevDaily, prevAiDaily],
      [pages, aiPages],
      [countries, aiCountries, devices, aiDevices],
      nonCommercial,
    ] = await Promise.all([
      Promise.all([
        query("overall", "date", DAILY_ROW_LIMIT),
        query("generativeAi", "date", DAILY_ROW_LIMIT),
        query("overall", "date", DAILY_ROW_LIMIT, prev),
        query("generativeAi", "date", DAILY_ROW_LIMIT, prev),
      ]),
      Promise.all([
        query("overall", "page", PAGE_ROW_LIMIT),
        query("generativeAi", "page", PAGE_ROW_LIMIT),
      ]),
      Promise.all([
        query("overall", "country", BREAKDOWN_ROW_LIMIT),
        query("generativeAi", "country", BREAKDOWN_ROW_LIMIT),
        query("overall", "device", BREAKDOWN_ROW_LIMIT),
        query("generativeAi", "device", BREAKDOWN_ROW_LIMIT),
      ]),
      ProjectNonCommercialPathRepository.list(projectId),
    ]);

    const pageRows = joinRows(pages, aiPages).map((page) => ({
      ...page,
      nonCommercial: matchesNonCommercialPath(page.key, nonCommercial),
    }));
    const byClicks = mostClicked(pageRows);

    return {
      connected: true as const,
      range: {
        startDate,
        endDate,
        prevStartDate: prev.startDate,
        prevEndDate: prev.endDate,
      },
      totals: split(sum(daily), sum(aiDaily)),
      prevTotals: split(sum(prevDaily), sum(prevAiDaily)),
      daily: sortBy(joinRows(daily, aiDaily), (day) => day.key),
      pages: byClicks.slice(0, TABLE_LIMIT),
      lowCtrInAi: sortBy(
        pageRows
          .map((page) => ({
            ...page,
            ctrGapPoints: (page.restCtr - page.aiCtr) * 100,
          }))
          .filter(
            (page) =>
              page.aiImpressions >= GAP_MIN_AI_IMPRESSIONS &&
              page.aiImpressionShare >= GAP_MIN_AI_SHARE &&
              page.ctrGapPoints >= GAP_MIN_POINTS,
          ),
        [(page) => page.ctrGapPoints, "desc"],
      ).slice(0, TABLE_LIMIT),
      withoutAi: byClicks
        .filter((page) => page.clicks > 0 && page.aiImpressions === 0)
        .slice(0, TABLE_LIMIT),
      folders: byFolder(pageRows),
      countries: mostClicked(joinRows(countries, aiCountries)),
      devices: mostClicked(joinRows(devices, aiDevices)),
    };
  } catch (error) {
    if (
      error instanceof GscNotConnectedError ||
      isExpectedGrantFailure(error)
    ) {
      return { connected: false as const };
    }
    throw error;
  }
}

export const GoogleAiSearchService = { getReport };
