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
