import { ProjectNonCommercialPathRepository } from "@/server/features/projects/repositories/ProjectNonCommercialPathRepository";
import { matchesNonCommercialPath } from "@/shared/nonCommercialPaths";
import { resolveDateRange } from "@/server/features/gsc/searchAnalytics";
import { GscService } from "@/server/features/gsc/services/GscService";
import { normalizeQueryText } from "@/shared/cannibalization";
import {
  ACTION_PLAN_KINDS,
  type ActionPlanCandidate,
  type ActionPlanItem,
  type ActionPlanKind,
  type ActionPlanList,
  type ActionPlanListInput,
  type ActionPlanRefreshResult,
  type ActionPlanSetStatusInput,
  type ActionPlanSourceStatus,
  type ActionPlanStatus,
} from "@/types/schemas/actionPlan";
import {
  ActionPlanRepository,
  type ActionPlanRow,
} from "./actionPlanRepository";
import {
  fromAudit,
  fromCannibalization,
  fromSearchOpportunities,
  fromWeeklyActions,
} from "./actionPlanSources";

const DAY_MS = 86_400_000;
const RESULT_AFTER_DAYS = 14;
const round1 = (value: number) => Math.round(value * 10) / 10;

function normalizeUrl(url: string | null) {
  if (!url) return "";
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
}

const keyOf = (item: ActionPlanCandidate) =>
  `${item.kind}|${normalizeUrl(item.targetUrl)}|${normalizeQueryText(item.identity)}`;

/**
 * Rebuilds the plan from every analysis. A source that fails only leaves its
 * items untouched; existing items keep their status.
 */
async function refreshActionPlan(project: {
  projectId: string;
  domain: string | null;
  locationCode: number;
  languageCode: string;
}): Promise<ActionPlanRefreshResult> {
  const now = new Date().toISOString();
  const prefixes = await ProjectNonCommercialPathRepository.list(
    project.projectId,
  );
  const results = await Promise.all([
    fromWeeklyActions(project.projectId),
    fromSearchOpportunities(project.projectId),
    fromCannibalization(project),
    fromAudit(project.projectId, prefixes),
  ]);

  const items = new Map<string, ActionPlanCandidate & { key: string }>();
  for (const result of results)
    for (const item of result.items) {
      if (
        prefixes.length &&
        item.kind !== "technical" &&
        matchesNonCommercialPath(item.targetUrl, prefixes) &&
        (item.kind !== "cannibalization" ||
          item.urls.every(({ url }) => matchesNonCommercialPath(url, prefixes)))
      )
        continue;
      const key = keyOf(item);
      const existing = items.get(key);
      if (!existing || existing.score < item.score)
        items.set(key, { ...item, key });
    }

  const sources: Record<ActionPlanKind, ActionPlanSourceStatus> = {
    ai_citation: "ready",
    search_ctr: "ready",
    search_top10: "ready",
    cannibalization: "ready",
    technical: "ready",
  };
  // A kind fed by several sources shows the first one that did not answer.
  for (const result of results)
    for (const kind of result.kinds)
      if (sources[kind] === "ready") sources[kind] = result.status;

  // Only kinds whose every source answered can retire items they no longer see.
  const failedKinds = new Set(
    results.filter((r) => r.status !== "ready").flatMap((r) => r.kinds),
  );
  // The GA4 purchase item comes from the search source: technical items are
  // retired only when both the audit and the search source answered.
  if (failedKinds.has("search_ctr")) failedKinds.add("technical");
  const refreshedKinds = ACTION_PLAN_KINDS.filter(
    (kind) => !failedKinds.has(kind),
  );

  const saved = await ActionPlanRepository.saveRefresh({
    projectId: project.projectId,
    items: [...items.values()],
    refreshedKinds,
    now,
  });
  return {
    refreshedAt: now,
    sources,
    ...saved,
    notes: [...new Set(results.flatMap((r) => r.notes))],
  };
}

/** Current Search Console numbers per page for done items old enough to measure. */
async function measureResults(projectId: string, rows: ActionPlanRow[]) {
  const cutoff = Date.now() - RESULT_AFTER_DAYS * DAY_MS;
  const due = rows.filter(
    (row) =>
      row.status === "done" &&
      row.doneAt &&
      row.targetUrl &&
      new Date(row.doneAt).getTime() <= cutoff,
  );
  const byPage = new Map<
    string,
    { position: number; ctr: number; clicks: number }
  >();
  if (!due.length) return { due, byPage, measuredAt: null };
  const range = resolveDateRange({ dateRange: "last_28_days" });
  try {
    const result = await GscService.getPerformance({
      projectId,
      dimensions: ["page"],
      startDate: range.startDate,
      endDate: range.endDate,
      rowLimit: 5000,
      type: "web",
      dataState: "all",
    });
    for (const row of result.rows) {
      const page = row.keys?.[0];
      if (page)
        byPage.set(normalizeUrl(page), {
          position: round1(row.position),
          ctr: row.ctr,
          clicks: row.clicks,
        });
    }
  } catch {
    // No Search Console now: the delta stays empty until the next read.
  }
  return { due, byPage, measuredAt: range.endDate };
}

async function listActionPlan(
  input: ActionPlanListInput & { itemIds?: string[] },
): Promise<ActionPlanList> {
  const all = await ActionPlanRepository.listItems({
    projectId: input.projectId,
  });
  const byKind: Record<ActionPlanKind, number> = {
    ai_citation: 0,
    search_ctr: 0,
    search_top10: 0,
    cannibalization: 0,
    technical: 0,
  };
  const byStatus: Record<ActionPlanStatus, number> = {
    todo: 0,
    queued: 0,
    in_progress: 0,
    done: 0,
    dismissed: 0,
  };
  for (const row of all) {
    byKind[row.kind]++;
    byStatus[row.status]++;
  }

  const filtered = all.filter(
    (row) =>
      (!input.itemIds || input.itemIds.includes(row.id)) &&
      (!input.kind || row.kind === input.kind) &&
      (!input.status?.length || input.status.includes(row.status)),
  );
  const page = filtered.slice(input.cursor, input.cursor + input.limit);
  const [urls, measured] = await Promise.all([
    ActionPlanRepository.listUrls(page.map((row) => row.id)),
    measureResults(input.projectId, page),
  ]);
  const dueIds = new Set(measured.due.map((row) => row.id));

  const items: ActionPlanItem[] = page.map((row) => {
    const now = measured.byPage.get(normalizeUrl(row.targetUrl));
    return {
      id: row.id,
      number: row.number,
      kind: row.kind,
      title: row.title,
      action: row.action,
      targetUrl: row.targetUrl,
      term: row.term,
      evidence: row.evidence,
      position: row.position,
      impressions: row.impressions,
      clicks: row.clicks,
      ctr: row.ctr,
      score: row.score,
      status: row.status,
      queuedRef: row.queuedRef,
      urls: urls
        .filter((u) => u.itemId === row.id)
        .map((u) => ({
          url: u.url,
          role: u.role,
          label: u.label,
        })),
      createdAt: row.createdAt,
      statusChangedAt: row.statusChangedAt,
      doneAt: row.doneAt,
      resultDelta:
        dueIds.has(row.id) && measured.measuredAt
          ? {
              measuredAt: measured.measuredAt,
              position: {
                before: row.baselinePosition,
                now: now?.position ?? null,
              },
              ctr: { before: row.baselineCtr, now: now?.ctr ?? null },
              clicks: { before: row.baselineClicks, now: now?.clicks ?? null },
            }
          : null,
    };
  });

  const next = input.cursor + input.limit;
  return {
    items,
    totalCount: filtered.length,
    nextCursor: next < filtered.length ? next : null,
    counts: { byKind, byStatus },
  };
}

/**
 * Moves items to a new status. Marking done stores the item's last measured
 * position, CTR and clicks as the baseline for the result comparison.
 */
async function setActionPlanItemStatus(input: ActionPlanSetStatusInput) {
  const rows = await ActionPlanRepository.getItems(input.projectId, input);
  const now = new Date().toISOString();
  await ActionPlanRepository.updateStatus(
    rows.map((row) => ({
      id: row.id,
      projectId: input.projectId,
      values: {
        status: input.status,
        statusChangedAt: now,
        ...(input.queuedRef !== undefined
          ? { queuedRef: input.queuedRef }
          : {}),
        ...(input.status === "done"
          ? {
              doneAt: now,
              baselinePosition: row.position,
              baselineCtr: row.ctr,
              baselineClicks: row.clicks,
            }
          : { doneAt: null }),
      },
    })),
  );
  const list = await listActionPlan({
    projectId: input.projectId,
    itemIds: rows.map((row) => row.id),
    limit: 100,
    cursor: 0,
  });
  return { items: list.items, updated: rows.length };
}

export const ActionPlanService = {
  refreshActionPlan,
  listActionPlan,
  setActionPlanItemStatus,
} as const;
