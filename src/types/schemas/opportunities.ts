import { z } from "zod";

export const OPPORTUNITY_ACTIONS = [
  "create",
  "improve",
  "consolidate",
] as const;

export const OPPORTUNITY_SORT_MODES = [
  "seo_priority",
  "estimated_revenue",
] as const;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const opportunitiesInputSchema = z
  .object({
    projectId: z.string().min(1),
    limit: z.number().int().min(1).max(100).default(30),
    sortBy: z.enum(OPPORTUNITY_SORT_MODES).default("seo_priority"),
    startDate: z.string().regex(DATE_PATTERN).optional(),
    endDate: z.string().regex(DATE_PATTERN).optional(),
  })
  .refine((v) => Boolean(v.startDate) === Boolean(v.endDate), {
    message: "Informe startDate e endDate juntos.",
  })
  .refine((v) => !v.startDate || !v.endDate || v.startDate <= v.endDate, {
    message: "startDate deve ser anterior ou igual a endDate.",
  });

export type OpportunityAction = (typeof OPPORTUNITY_ACTIONS)[number];
export type OpportunitySortBy = (typeof OPPORTUNITY_SORT_MODES)[number];

export type OpportunitySource =
  | "keyword_gap"
  | "cannibalization"
  | "personal_difficulty"
  | "on_page";

export type OpportunityFactorKey = "demand" | "chance" | "confidence";

export type OpportunityFactor = {
  key: OpportunityFactorKey;
  /** 0-100; null when no signal was available (scored as neutral 50). */
  score: number | null;
  weight: number;
  detail: string;
};

export type OpportunityCompetitor = {
  domain: string;
  url: string | null;
  position: number | null;
};

export type OpportunityProductSource = "sku_param" | "slug_id" | "product_slug";

export type OpportunityProduct = {
  id: string;
  source: OpportunityProductSource;
};

export type OpportunityRevenueConfidence = "high" | "medium" | "low";
export type OpportunityRevenueRateSource = "landing_page" | "site_average";

export type OpportunityObservedMetrics = {
  periodStart: string;
  periodEnd: string;
  sessions: number;
  transactions: number;
  /** Observed GA4 organic purchaseRevenue in the period. */
  revenue: number;
  conversionRate: number | null;
  averageTicket: number | null;
  gscClicks: number | null;
  gscImpressions: number | null;
  gscCtr: number | null;
  gscPosition: number | null;
};

export type OpportunityRevenueRange = {
  min: number;
  base: number;
  max: number;
};

export type OpportunityRevenueEstimate = {
  currencyCode: string;
  incrementalClicks: OpportunityRevenueRange;
  revenue: OpportunityRevenueRange;
  conversionRate: number;
  averageTicket: number;
  rateSource: OpportunityRevenueRateSource;
  confidence: OpportunityRevenueConfidence;
  confidenceScore: number;
  assumptions: string[];
};

export type OpportunityRevenueDeduplication = {
  isDuplicate: boolean;
  primaryKey: string | null;
  primaryKeyword: string | null;
  matchType: "url" | "product" | null;
  reason: string | null;
};

export type OpportunityRevenue = {
  currencyCode: string;
  observed: OpportunityObservedMetrics | null;
  estimate: OpportunityRevenueEstimate | null;
  deduplication: OpportunityRevenueDeduplication | null;
};

export type OpportunityRevenueStatus =
  | "ready"
  | "ga4_not_connected"
  | "no_revenue_data"
  | "ga4_unavailable";

export type OpportunityRevenueSummary = {
  status: OpportunityRevenueStatus;
  currencyCode: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  ga4MatchedOpportunities: number;
  gscMatchedOpportunities: number;
  deduplicatedCount: number;
  totalObservedRevenue: number | null;
  totalEstimatedRevenue: OpportunityRevenueRange | null;
};

export type OpportunityItem = {
  key: string;
  keyword: string;
  /** Additional normalized keywords merged into this same page/opportunity. */
  relatedKeywords: string[];
  action: OpportunityAction;
  priority: number;
  factors: OpportunityFactor[];
  searchVolume: number | null;
  targetPosition: number | null;
  competitor: OpportunityCompetitor | null;
  suggestedUrl: string | null;
  suggestedUrlReason: string;
  product: OpportunityProduct | null;
  conflictUrls: string[];
  auditGaps: string[];
  sources: OpportunitySource[];
  revenue: OpportunityRevenue | null;
};

export type OpportunityReport = {
  projectId: string;
  sortBy: OpportunitySortBy;
  counts: Record<OpportunityAction, number>;
  items: OpportunityItem[];
  revenueSummary: OpportunityRevenueSummary;
  limitations: string[];
};

export const seoGeoInputSchema = z.object({
  projectId: z.string().min(1),
  days: z
    .union([z.literal(7), z.literal(28), z.literal(90)])
    .default(28)
    .describe("Same window for Search Console and AI answers."),
});

export type SeoGeoInput = z.infer<typeof seoGeoInputSchema>;

/** strong: top 10 with clicks; weak: shows up without traction; absent: no row. */
export type SeoGeoSeoState = "strong" | "weak" | "absent" | "unknown";
/** no_sample: no AI answer covers the term in the period. */
export type SeoGeoAiState = "cited" | "mentioned" | "absent" | "no_sample";
export type SeoGeoGap =
  | "seo_gap"
  | "geo_gap"
  | "both"
  | "aligned"
  | "incomparable";

/** Search Console figures: clicks and impressions are counts, position a rank. */
export type SeoGeoOrganic = {
  queryClicks: number;
  queryImpressions: number;
  queryPosition: number | null;
  pageClicks: number | null;
  pageImpressions: number | null;
  pagePosition: number | null;
};

/** AI figures, each over `answers` (answered prompts matching the term). */
export type SeoGeoAi = {
  answers: number;
  mentions: number;
  citations: number;
  /** Answers citing the suggested URL itself. */
  pageCitations: number;
  /** Answers citing a competitor and none of your pages. */
  competitorOnly: number;
  promptIds: string[];
};

export type SeoGeoRow = {
  key: string;
  keyword: string;
  url: string | null;
  action: OpportunityAction;
  organic: SeoGeoOrganic | null;
  ai: SeoGeoAi;
  seoState: SeoGeoSeoState;
  aiState: SeoGeoAiState;
  gap: SeoGeoGap;
  /** Why the two samples may not compare. */
  sampleNotes: string[];
};

export type SeoGeoComparison = {
  days: number;
  /** Inclusive dates both sources cover; Search Console lags ~3 days. */
  periodStart: string;
  periodEnd: string;
  gscStatus: "ready" | "not_connected" | "unavailable";
  /** Unbranded answered AI collections read in the period. */
  aiAnswers: number;
  market: {
    project: { locationCode: number; languageCode: string };
    ai: { locationCode: number; languageCode: string } | null;
    compatible: boolean;
  };
  rows: SeoGeoRow[];
  limitations: string[];
};

export const recommendationBatchInputSchema = z.object({
  projectId: z.string().min(1),
  days: z.union([z.literal(7), z.literal(28), z.literal(90)]).default(28),
  /** Key of the last recommendation already processed; omit to start over. */
  cursor: z.string().max(2000).optional(),
  batchSize: z.number().int().min(1).max(200).default(100),
  /** Rebuild the month from the current comparison; statuses are kept. */
  regenerate: z.boolean().optional(),
});

export const recommendationStatuses = ["open", "done", "dismissed"] as const;
export type RecommendationStatus = (typeof recommendationStatuses)[number];

export const recommendationStatusInputSchema = z.object({
  projectId: z.string().min(1),
  key: z.string().min(1).max(2000),
  status: z.enum(recommendationStatuses),
});

export type RecommendationBatchInput = z.infer<
  typeof recommendationBatchInputSchema
>;

export type RecommendationKind =
  | "create_page"
  | "improve_page"
  | "consolidate_pages"
  | "earn_ai_citation";

/** One evidence-backed suggestion; `key` dedupes by month, URL, term and action. */
export type Recommendation = {
  key: string;
  kind: RecommendationKind;
  term: string;
  url: string | null;
  month: string;
  gap: SeoGeoGap;
  status: RecommendationStatus;
  /** First time a batch served it; null until then. */
  seenAt: string | null;
  evidence: {
    clicks: number | null;
    position: number | null;
    aiAnswers: number;
    aiCitations: number;
  };
};

export type RecommendationBatch = {
  month: string;
  periodStart: string;
  periodEnd: string;
  /** When the month was generated from the comparison. */
  generatedAt: string;
  /** Monthly capacity the pipeline is sized for. */
  target: number;
  distinct: number;
  duplicates: number;
  /** Opportunities skipped because one of the sources had no sample. */
  withoutEvidence: number;
  /** insufficient_data: fewer distinct recommendations than the target. */
  status: "ready" | "insufficient_data";
  shortfall: number;
  /** Recommendations already returned before this batch. */
  processed: number;
  batch: Recommendation[];
  /** Pass back as `cursor` to resume; null when nothing is left. */
  nextCursor: string | null;
  /** Paid provider calls made to build the batch (always 0: reads only). */
  paidCalls: 0;
};
