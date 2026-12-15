import { sort } from "remeda";
import { GscService } from "@/server/features/gsc/services/GscService";
import { resolveDateRange } from "@/server/features/gsc/searchAnalytics";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import type {
  ContentDecay,
  DecayCause,
  DecayPage,
  DecayQuery,
} from "@/types/schemas/contentDecay";

const PERIOD_DAYS = 90;
const WEEKS = 12;
const MIN_DROP = 0.2;
const MIN_CLICKS_LOST = 20;
const MIN_POSITION_LOSS = 2;
const DAY_MS = 86_400_000;

const emptyWeeks = () => Array.from({ length: WEEKS }, () => 0);
const round1 = (value: number) => Math.round(value * 10) / 10;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

type Totals = { clicks: number; impressions: number; weighted: number };

function addRow(
  map: Map<string, Totals>,
  key: string,
  row: GscSearchAnalyticsRow,
) {
  const entry = map.get(key) ?? { clicks: 0, impressions: 0, weighted: 0 };
  entry.clicks += row.clicks;
  entry.impressions += row.impressions;
  entry.weighted += row.position * row.impressions;
  map.set(key, entry);
}

const position = (t: Totals) =>
  t.impressions ? round1(t.weighted / t.impressions) : 0;

/** Start of the last run of 2+ consecutive weeks below the old weekly average. */
function sustainedStart(weekly: number[], baseline: number) {
  let start: number | null = null;
  let runStart = -1;
  for (let i = 0; i <= weekly.length; i++) {
    const below = i < weekly.length && (weekly[i] ?? 0) < baseline;
    if (below && runStart < 0) runStart = i;
    if (!below && runStart >= 0) {
      if (i - runStart >= 2) start = runStart;
      runStart = -1;
    }
  }
  return start;
}

function classify(before: Totals, now: Totals): DecayCause {
  if (position(now) - position(before) >= MIN_POSITION_LOSS)
    return "lost_position";
  const impressionsDrop = 1 - now.impressions / (before.impressions || 1);
  const ctrDrop =
    1 -
    now.clicks /
      (now.impressions || 1) /
      (before.clicks / (before.impressions || 1) || 1);
  return impressionsDrop >= ctrDrop ? "less_demand" : "ctr_dropped";
}

async function load(
  projectId: string,
  dimensions: ("date" | "page" | "query")[],
  startDate: string,
  endDate: string,
) {
  const result = await GscService.getPerformance({
    projectId,
    dimensions,
    startDate,
    endDate,
    rowLimit: 25000,
    type: "web",
    dataState: "all",
  });
  return result.rows;
}

/**
 * Pages losing at least 20% of clicks (and 20 clicks) over the last 90 days
 * against the 90 before, with the likely cause and when the drop started.
 */
async function getDecayingPages(input: {
  projectId: string;
  today?: Date;
}): Promise<ContentDecay> {
  // Last day Search Console has data for.
  const endMs = Date.parse(
    resolveDateRange({ dateRange: "last_28_days" }, input.today).endDate,
  );
  const nowStart = endMs - (PERIOD_DAYS - 1) * DAY_MS;
  const beforeEnd = nowStart - DAY_MS;
  const beforeStart = beforeEnd - (PERIOD_DAYS - 1) * DAY_MS;
  const period = { start: iso(nowStart), end: iso(endMs) };

  let daily: GscSearchAnalyticsRow[];
  try {
    daily = await load(
      input.projectId,
      ["date", "page"],
      iso(beforeStart),
      iso(endMs),
    );
  } catch (error) {
    return {
      status:
        error instanceof GscNotConnectedError ? "not_connected" : "unavailable",
      period,
      pages: [],
    };
  }

  const before = new Map<string, Totals>();
  const now = new Map<string, Totals>();
  const weeks = new Map<string, number[]>();
  for (const row of daily) {
    const [date, page] = row.keys ?? [];
    if (!date || !page) continue;
    const ms = Date.parse(date);
    if (ms >= nowStart) {
      addRow(now, page, row);
      // Weeks count back from the last day; the oldest partial week is dropped.
      const week = WEEKS - 1 - Math.floor((endMs - ms) / (7 * DAY_MS));
      if (week >= 0) {
        const series = weeks.get(page) ?? emptyWeeks();
        series[week] = (series[week] ?? 0) + row.clicks;
        weeks.set(page, series);
      }
    } else addRow(before, page, row);
  }

  const candidates: DecayPage[] = [];
  for (const [url, past] of before) {
    const current = now.get(url) ?? { clicks: 0, impressions: 0, weighted: 0 };
    const lost = past.clicks - current.clicks;
    if (lost < MIN_CLICKS_LOST || lost / past.clicks < MIN_DROP) continue;
    const baselineWeekly = past.clicks / (PERIOD_DAYS / 7);
    const series = weeks.get(url) ?? emptyWeeks();
    const startWeek = sustainedStart(series, baselineWeekly);
    // A single bad week is noise, not decay.
    if (startWeek === null) continue;
    candidates.push({
      url,
      clicksBefore: past.clicks,
      clicksNow: current.clicks,
      changePercent: Math.round((-lost / past.clicks) * 100),
      clicksLost: lost,
      positionBefore: position(past),
      positionNow: position(current),
      cause: classify(past, current),
      startedAt: iso(endMs - (WEEKS - startWeek) * 7 * DAY_MS + DAY_MS),
      weekly: series.map((clicks, i) => ({
        weekStart: iso(endMs - (WEEKS - i) * 7 * DAY_MS + DAY_MS),
        clicks,
      })),
      baselineWeekly: round1(baselineWeekly),
      topLostQueries: [],
    });
  }
  const pages = sort(candidates, (a, b) => b.clicksLost - a.clicksLost);
  if (pages.length)
    await attachLostQueries(input.projectId, pages, {
      beforeStart,
      beforeEnd,
      nowStart,
      endMs,
    });
  return { status: "ready", period, pages };
}

/** The five queries that lost the most clicks on each decaying page. */
async function attachLostQueries(
  projectId: string,
  pages: DecayPage[],
  range: {
    beforeStart: number;
    beforeEnd: number;
    nowStart: number;
    endMs: number;
  },
) {
  let rows: GscSearchAnalyticsRow[][];
  try {
    rows = await Promise.all([
      load(
        projectId,
        ["page", "query"],
        iso(range.beforeStart),
        iso(range.beforeEnd),
      ),
      load(projectId, ["page", "query"], iso(range.nowStart), iso(range.endMs)),
    ]);
  } catch {
    return;
  }
  const [past, current] = rows;
  const byPage = new Map<string, Map<string, DecayQuery>>();
  const tally = (
    list: GscSearchAnalyticsRow[] | undefined,
    field: "clicksBefore" | "clicksNow",
  ) => {
    for (const row of list ?? []) {
      const [page, query] = row.keys ?? [];
      if (!page || !query) continue;
      const queries = byPage.get(page) ?? new Map<string, DecayQuery>();
      const entry = queries.get(query) ?? {
        query,
        clicksBefore: 0,
        clicksNow: 0,
      };
      entry[field] += row.clicks;
      queries.set(query, entry);
      byPage.set(page, queries);
    }
  };
  tally(past, "clicksBefore");
  tally(current, "clicksNow");
  for (const page of pages)
    page.topLostQueries = sort(
      [...(byPage.get(page.url)?.values() ?? [])].filter(
        (q) => q.clicksBefore > q.clicksNow,
      ),
      (a, b) => b.clicksBefore - b.clicksNow - (a.clicksBefore - a.clicksNow),
    ).slice(0, 5);
}

export const ContentDecayService = { getDecayingPages } as const;
