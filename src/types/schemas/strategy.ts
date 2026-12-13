import { z } from "zod";
import { savedKeywordsSearchSchema } from "@/types/schemas/keywords";

export const STRATEGY_INTENTS = [
  "informational",
  "commercial",
  "transactional",
  "navigational",
  "unknown",
] as const;

export const STRATEGY_PAGE_TYPES = [
  "category",
  "product",
  "guide",
  "comparison",
  "landing",
  "other",
] as const;

export const STRATEGY_TARGET_TYPES = [
  "existing",
  "proposed",
  "unassigned",
] as const;

export const STRATEGY_GROUP_STATUSES = [
  "draft",
  "planned",
  "in_progress",
  "published",
] as const;

export const STRATEGY_GROUPING_BASES = [
  "serp_overlap",
  "tag_intent",
  "lexical_intent",
  "manual",
] as const;

export const STRATEGY_CONFLICT_TYPES = [
  "duplicate_target_url",
  "cannibalization_case",
  "ranking_url_conflict",
] as const;

export const STRATEGY_CONFLICT_SEVERITIES = ["high", "medium"] as const;

export type StrategyIntent = (typeof STRATEGY_INTENTS)[number];
export type StrategyPageType = (typeof STRATEGY_PAGE_TYPES)[number];
export type StrategyTargetType = (typeof STRATEGY_TARGET_TYPES)[number];
export type StrategyGroupStatus = (typeof STRATEGY_GROUP_STATUSES)[number];
export type StrategyGroupingBasis = (typeof STRATEGY_GROUPING_BASES)[number];
export type StrategyConflictType = (typeof STRATEGY_CONFLICT_TYPES)[number];
export type StrategyConflictSeverity =
  (typeof STRATEGY_CONFLICT_SEVERITIES)[number];

export const strategyIntentSchema = z.enum(STRATEGY_INTENTS);
export const strategyPageTypeSchema = z.enum(STRATEGY_PAGE_TYPES);
export const strategyTargetTypeSchema = z.enum(STRATEGY_TARGET_TYPES);
export const strategyGroupStatusSchema = z.enum(STRATEGY_GROUP_STATUSES);
export const strategyGroupingBasisSchema = z.enum(STRATEGY_GROUPING_BASES);

const strategyUrlInputSchema = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .optional()
  .transform((value) => {
    if (!value) return null;
    return value;
  });

export const getStrategyPlanInputSchema = z.object({
  projectId: z.string().min(1),
  tagIds: z.array(z.string().min(1)).max(50).optional(),
});

export const saveStrategyGroupInputSchema = z
  .object({
    projectId: z.string().min(1),
    groupId: z.string().min(1).optional(),
    name: z.string().trim().min(1, "Informe o nome do grupo.").max(160),
    intent: strategyIntentSchema,
    pageType: strategyPageTypeSchema,
    targetType: strategyTargetTypeSchema.default("unassigned"),
    targetUrl: strategyUrlInputSchema,
    status: strategyGroupStatusSchema.default("planned"),
    notes: z
      .string()
      .trim()
      .max(1000)
      .nullable()
      .optional()
      .transform((value) => (value ? value : null)),
    keywordIds: z.array(z.string().min(1)).max(500),
    primaryKeywordId: z.string().min(1).nullable().optional(),
    groupingBasis: strategyGroupingBasisSchema.default("manual"),
    serpOverlapScore: z.number().min(0).max(1).nullable().optional(),
  })
  .refine(
    (value) =>
      value.targetType === "unassigned" ||
      (typeof value.targetUrl === "string" && value.targetUrl.length > 0),
    {
      message:
        "Informe a URL de destino quando o tipo for existente ou proposta.",
      path: ["targetUrl"],
    },
  );

export const strategySuggestionDraftSchema = z.object({
  name: z.string().trim().min(1).max(160),
  intent: strategyIntentSchema,
  pageType: strategyPageTypeSchema,
  targetType: strategyTargetTypeSchema.default("unassigned"),
  targetUrl: strategyUrlInputSchema,
  status: strategyGroupStatusSchema.default("planned"),
  notes: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .optional()
    .transform((value) => (value ? value : null)),
  keywordIds: z.array(z.string().min(1)).min(1).max(500),
  primaryKeywordId: z.string().min(1).nullable().optional(),
  groupingBasis: strategyGroupingBasisSchema.default("lexical_intent"),
  serpOverlapScore: z.number().min(0).max(1).nullable().optional(),
});

export const applyStrategySuggestionsInputSchema = z.object({
  projectId: z.string().min(1),
  groups: z.array(strategySuggestionDraftSchema).min(1).max(100),
});

export const deleteStrategyGroupInputSchema = z.object({
  projectId: z.string().min(1),
  groupId: z.string().min(1),
});

export const moveStrategyKeywordInputSchema = z.object({
  projectId: z.string().min(1),
  savedKeywordId: z.string().min(1),
  targetGroupId: z.string().min(1).nullable(),
});

export const savedPageSearchSchema = savedKeywordsSearchSchema.extend({
  view: z.enum(["list", "planner"]).optional().catch(undefined),
});

export type SavedPageSearch = z.infer<typeof savedPageSearchSchema>;
export type GetStrategyPlanInput = z.infer<typeof getStrategyPlanInputSchema>;
export type SaveStrategyGroupInput = z.infer<
  typeof saveStrategyGroupInputSchema
>;
export type ApplyStrategySuggestionsInput = z.infer<
  typeof applyStrategySuggestionsInputSchema
>;
export type DeleteStrategyGroupInput = z.infer<
  typeof deleteStrategyGroupInputSchema
>;
export type MoveStrategyKeywordInput = z.infer<
  typeof moveStrategyKeywordInputSchema
>;

export type StrategyKeywordTag = {
  id: string;
  name: string;
  normalizedName: string;
  color: string | null;
};

export type StrategyKeywordItem = {
  id: string;
  keyword: string;
  searchVolume: number | null;
  keywordDifficulty: number | null;
  personalDifficulty: number | null;
  personalDifficultyConfidence: "high" | "medium" | "low" | null;
  intent: StrategyIntent;
  inferredPageType: StrategyPageType;
  isPrimary: boolean;
  tags: StrategyKeywordTag[];
  rankingUrl: string | null;
  rankingPosition: number | null;
  hasCachedSerp: boolean;
};

export type StrategyConflict = {
  type: StrategyConflictType;
  severity: StrategyConflictSeverity;
  message: string;
  relatedGroupIds: string[];
  relatedGroupNames: string[];
  conflictingUrls: string[];
  relatedCaseIds: string[];
};

export type StrategyGroupMetrics = {
  keywordCount: number;
  totalSearchVolume: number;
  avgKeywordDifficulty: number | null;
  avgPersonalDifficulty: number | null;
  personalDifficultyCoverage: number;
  cachedSerpCoverage: number;
};

export type StrategyGroupItem = {
  id: string;
  projectId: string;
  name: string;
  intent: StrategyIntent;
  pageType: StrategyPageType;
  targetType: StrategyTargetType;
  targetUrl: string | null;
  normalizedTargetUrl: string | null;
  status: StrategyGroupStatus;
  notes: string | null;
  groupingBasis: StrategyGroupingBasis;
  serpOverlapScore: number | null;
  createdAt: string;
  updatedAt: string;
  primaryKeyword: string | null;
  metrics: StrategyGroupMetrics;
  tags: StrategyKeywordTag[];
  keywords: StrategyKeywordItem[];
  conflicts: StrategyConflict[];
};

export type StrategySuggestedGroup = {
  suggestionKey: string;
  name: string;
  intent: StrategyIntent;
  pageType: StrategyPageType;
  targetType: StrategyTargetType;
  targetUrl: string | null;
  normalizedTargetUrl: string | null;
  targetReason: string;
  groupingBasis: StrategyGroupingBasis;
  serpOverlapScore: number | null;
  primaryKeyword: string | null;
  primaryKeywordId: string | null;
  metrics: StrategyGroupMetrics;
  tags: StrategyKeywordTag[];
  keywords: StrategyKeywordItem[];
  conflicts: StrategyConflict[];
};

export type StrategyExistingUrlOption = {
  url: string;
  normalizedUrl: string;
  source: "key_page" | "rank_tracking" | "audit";
  label: string;
  role: string | null;
  topic: string | null;
};

export type StrategyCannibalizationSignal = {
  caseId: string;
  query: string;
  normalizedQuery: string;
  severity: "high" | "medium" | "low";
  classification: string;
  primaryUrl: string | null;
  urls: string[];
  normalizedUrls: string[];
};

export type StrategyPlanSummary = {
  totalSavedKeywords: number;
  mappedKeywordsCount: number;
  unassignedKeywordsCount: number;
  totalGroups: number;
  suggestedGroupsCount: number;
  totalPlannedVolume: number;
  avgKeywordDifficulty: number | null;
  avgPersonalDifficulty: number | null;
  conflictGroupsCount: number;
  cachedSerpKeywordsCount: number;
};

export type StrategyPlanResponse = {
  projectId: string;
  projectDomain: string | null;
  projectContextSummary: string | null;
  availableTags: Array<StrategyKeywordTag & { keywordCount: number }>;
  existingUrls: StrategyExistingUrlOption[];
  cannibalizationSignals: StrategyCannibalizationSignal[];
  groups: StrategyGroupItem[];
  suggestedGroups: StrategySuggestedGroup[];
  unassignedKeywords: StrategyKeywordItem[];
  summary: StrategyPlanSummary;
  limitations: string[];
};
