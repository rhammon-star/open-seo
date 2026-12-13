import { z } from "zod";

export const OPPORTUNITY_ACTIONS = [
  "create",
  "improve",
  "consolidate",
] as const;

export const opportunitiesInputSchema = z.object({
  projectId: z.string().min(1),
  limit: z.number().int().min(1).max(100).default(30),
});

export type OpportunityAction = (typeof OPPORTUNITY_ACTIONS)[number];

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
};

export type OpportunityReport = {
  projectId: string;
  counts: Record<OpportunityAction, number>;
  items: OpportunityItem[];
  limitations: string[];
};
