import { sort } from "remeda";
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
} from "@/types/schemas/opportunities";

/** Monthly capacity per project the batches are sized and checked against. */
const MONTHLY_TARGET = 800;
// Every candidate the report can build: four local sources, 100 each.
const OPPORTUNITY_LIMIT = 400;

const SEO_KIND: Record<OpportunityAction, RecommendationKind> = {
  create: "create_page",
  improve: "improve_page",
  consolidate: "consolidate_pages",
};

/**
 * Evidence-backed recommendations from the SEO × AI comparison, deduplicated
 * by month, URL, term and action and served in key order. Resuming from a
 * cursor never repeats or skips one, and nothing is invented to reach the
 * monthly target.
 */
async function getRecommendationBatch(input: {
  context: SeoGeoContext;
  days: RecommendationBatchInput["days"];
  cursor?: string;
  batchSize: number;
}): Promise<RecommendationBatch> {
  const comparison = await SeoGeoService.getSeoGeoComparison({
    context: input.context,
    days: input.days,
    limit: OPPORTUNITY_LIMIT,
  });
  const month = comparison.periodEnd.slice(0, 7);
  const byKey = new Map<string, Recommendation>();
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
        key,
        kind,
        term: row.keyword,
        url: row.url,
        month,
        gap: row.gap,
        evidence: {
          clicks: row.organic?.queryClicks ?? null,
          position: row.organic?.queryPosition ?? null,
          aiAnswers: row.ai.answers,
          aiCitations: row.ai.citations,
        },
      });
    }
  }
  const ordered = sort([...byKey.values()], (a, b) =>
    a.key.localeCompare(b.key),
  );
  const { cursor } = input;
  const processed = cursor
    ? ordered.filter((r) => r.key.localeCompare(cursor) <= 0).length
    : 0;
  const batch = ordered.slice(processed, processed + input.batchSize);
  const last = batch.at(-1);
  return {
    month,
    periodStart: comparison.periodStart,
    periodEnd: comparison.periodEnd,
    target: MONTHLY_TARGET,
    distinct: ordered.length,
    duplicates,
    withoutEvidence,
    status: ordered.length < MONTHLY_TARGET ? "insufficient_data" : "ready",
    shortfall: Math.max(0, MONTHLY_TARGET - ordered.length),
    processed,
    batch,
    nextCursor:
      last && processed + batch.length < ordered.length ? last.key : null,
    paidCalls: 0,
  };
}

export const RecommendationBatchService = { getRecommendationBatch } as const;
