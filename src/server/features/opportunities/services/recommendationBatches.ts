import {
  RecommendationRepository,
  type RecommendationInsert,
  type RecommendationRow,
} from "@/server/features/opportunities/repositories/recommendationRepository";
import { resolveDateRange } from "@/server/features/gsc/searchAnalytics";
import {
  pageKey,
  SeoGeoService,
  type SeoGeoContext,
} from "@/server/features/opportunities/services/seoGeoComparison";
import { normalizeQueryText } from "@/shared/cannibalization";
import type {
  OpportunityAction,
  Recommendation,
  RecommendationBatch,
  RecommendationBatchInput,
  RecommendationKind,
  RecommendationStatus,
} from "@/types/schemas/opportunities";

/** Monthly capacity per project the batches are sized and checked against. */
const MONTHLY_TARGET = 800;
// Every candidate the report can build: four local sources, 100 each.
const OPPORTUNITY_LIMIT = 400;

// Same windows as the SEO × AI comparison, so the month is known without it.
const RANGE = {
  7: "last_7_days",
  28: "last_28_days",
  90: "last_3_months",
} as const;

const SEO_KIND: Record<OpportunityAction, RecommendationKind> = {
  create: "create_page",
  improve: "improve_page",
  consolidate: "consolidate_pages",
};

/**
 * Builds the month's evidence-backed recommendations from the SEO × AI
 * comparison, deduplicated by month, URL, term and action, and stores them.
 */
async function generateMonth(
  context: SeoGeoContext,
  days: RecommendationBatchInput["days"],
  month: string,
) {
  const comparison = await SeoGeoService.getSeoGeoComparison({
    context,
    days,
    limit: OPPORTUNITY_LIMIT,
  });
  const byKey = new Map<string, RecommendationInsert>();
  let duplicates = 0;
  let withoutEvidence = 0;
  for (const row of comparison.rows) {
    if (row.gap === "incomparable") {
      withoutEvidence++;
      continue;
    }
    const kinds: RecommendationKind[] = [];
    if (row.gap === "seo_gap" || row.gap === "both")
      kinds.push(SEO_KIND[row.action]);
    if (row.gap === "geo_gap" || row.gap === "both")
      kinds.push("earn_ai_citation");
    for (const kind of kinds) {
      const key = [
        month,
        pageKey(row.url) ?? "",
        normalizeQueryText(row.keyword),
        kind,
      ].join("|");
      if (byKey.has(key)) {
        duplicates++;
        continue;
      }
      byKey.set(key, {
        month,
        key,
        kind,
        term: row.keyword,
        url: row.url,
        gap: row.gap,
        clicks: row.organic?.queryClicks ?? null,
        position: row.organic?.queryPosition ?? null,
        aiAnswers: row.ai.answers,
        aiCitations: row.ai.citations,
      });
    }
  }
  await RecommendationRepository.saveMonth(
    {
      projectId: context.projectId,
      month,
      days,
      periodStart: comparison.periodStart,
      periodEnd: comparison.periodEnd,
      duplicates,
      withoutEvidence,
    },
    [...byKey.values()],
  );
}

function toRecommendation(row: RecommendationRow): Recommendation {
  return {
    key: row.key,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written only from RecommendationKind
    kind: row.kind as RecommendationKind,
    term: row.term,
    url: row.url,
    month: row.month,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written only from SeoGeoGap
    gap: row.gap as Recommendation["gap"],
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written only from RecommendationStatus
    status: row.status as RecommendationStatus,
    seenAt: row.seenAt,
    evidence: {
      clicks: row.clicks,
      position: row.position,
      aiAnswers: row.aiAnswers,
      aiCitations: row.aiCitations,
    },
  };
}

/**
 * The month's recommendations in key order, generated once per project and
 * month and then served from the database. Resuming from a cursor never
 * repeats or skips one, nothing is invented to reach the monthly target, and
 * `regenerate` rebuilds the month while keeping each recommendation's status.
 */
async function getRecommendationBatch(input: {
  context: SeoGeoContext;
  days: RecommendationBatchInput["days"];
  cursor?: string;
  batchSize: number;
  regenerate?: boolean;
}): Promise<RecommendationBatch> {
  const { projectId } = input.context;
  const { endDate } = resolveDateRange({ dateRange: RANGE[input.days] });
  const month = endDate.slice(0, 7);
  let meta = input.regenerate
    ? null
    : await RecommendationRepository.getMonth(projectId, month);
  if (!meta) {
    await generateMonth(input.context, input.days, month);
    meta = await RecommendationRepository.getMonth(projectId, month);
  }
  if (!meta) throw new Error("Recommendation month was not saved");
  const { cursor } = input;
  const [distinct, processed, rows] = await Promise.all([
    RecommendationRepository.countMonth(projectId, month),
    cursor ? RecommendationRepository.countMonth(projectId, month, cursor) : 0,
    RecommendationRepository.listBatch(
      projectId,
      month,
      cursor,
      input.batchSize,
    ),
  ]);
  const seenAt = new Date().toISOString();
  await RecommendationRepository.markSeen(
    projectId,
    rows.map((row) => row.key),
    seenAt,
  );
  const last = rows.at(-1);
  return {
    month,
    periodStart: meta.periodStart,
    periodEnd: meta.periodEnd,
    generatedAt: meta.generatedAt,
    target: MONTHLY_TARGET,
    distinct,
    duplicates: meta.duplicates,
    withoutEvidence: meta.withoutEvidence,
    status: distinct < MONTHLY_TARGET ? "insufficient_data" : "ready",
    shortfall: Math.max(0, MONTHLY_TARGET - distinct),
    processed,
    batch: rows.map((row) =>
      toRecommendation({ ...row, seenAt: row.seenAt ?? seenAt }),
    ),
    nextCursor: last && processed + rows.length < distinct ? last.key : null,
    paidCalls: 0,
  };
}

/** Marks one of the project's recommendations done, dismissed or open again. */
async function setRecommendationStatus(input: {
  projectId: string;
  key: string;
  status: RecommendationStatus;
}) {
  const found = await RecommendationRepository.setStatus(
    input.projectId,
    input.key,
    input.status,
  );
  return { found };
}

export const RecommendationBatchService = {
  getRecommendationBatch,
  setRecommendationStatus,
} as const;
