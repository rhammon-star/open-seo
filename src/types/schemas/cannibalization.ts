import { z } from "zod";
import type {
  CannibalizationCoverage,
  CannibalizationGscStatus,
  CannibalizationHealth,
  CannibalizationHealthStatus,
  CannibalizationSummary,
} from "@/shared/cannibalization";

export type {
  CannibalizationCoverage,
  CannibalizationGscStatus,
  CannibalizationHealth,
  CannibalizationHealthStatus,
  CannibalizationSummary,
};

export const CANNIBALIZATION_CLASSIFICATIONS = [
  "probable_conflict",
  "legitimate_variant",
  "duplication",
  "inconclusive",
] as const;
export type CannibalizationClassification =
  (typeof CANNIBALIZATION_CLASSIFICATIONS)[number];

export const CANNIBALIZATION_CONFIDENCE_LEVELS = [
  "high",
  "medium",
  "low",
] as const;
export type CannibalizationConfidenceLevel =
  (typeof CANNIBALIZATION_CONFIDENCE_LEVELS)[number];

export const CANNIBALIZATION_DEVICES = ["all", "desktop", "mobile"] as const;
export type CannibalizationDeviceFilter =
  (typeof CANNIBALIZATION_DEVICES)[number];
export type CannibalizationDevice = "desktop" | "mobile" | "all";

export const CANNIBALIZATION_EVIDENCE_AXES = [
  "intent",
  "alternation",
  "impressions",
  "data_coverage",
] as const;
export type CannibalizationEvidenceAxis =
  (typeof CANNIBALIZATION_EVIDENCE_AXES)[number];

export const CANNIBALIZATION_PAGE_ROLES = [
  "category",
  "product",
  "variant",
  "informational",
  "homepage",
  "other",
] as const;
export type CannibalizationPageRole =
  (typeof CANNIBALIZATION_PAGE_ROLES)[number];

export const CANNIBALIZATION_DATA_SOURCES = [
  "gsc_and_rank_tracking",
  "rank_tracking_only",
  "gsc_only",
] as const;
export type CannibalizationDataSource =
  (typeof CANNIBALIZATION_DATA_SOURCES)[number];

export const CANNIBALIZATION_DATE_RANGES = [
  "last_7_days",
  "last_28_days",
  "last_3_months",
] as const;
export type CannibalizationDateRange =
  (typeof CANNIBALIZATION_DATE_RANGES)[number];

export const CANNIBALIZATION_SEVERITIES = ["high", "medium", "low"] as const;
export type CannibalizationSeverity =
  (typeof CANNIBALIZATION_SEVERITIES)[number];

export const CANNIBALIZATION_CASE_STATUSES = [
  "open",
  "in_progress",
  "monitoring",
  "resolved",
  "reopened",
  "ignored",
] as const;
export type CannibalizationCaseStatus =
  (typeof CANNIBALIZATION_CASE_STATUSES)[number];

export const CANNIBALIZATION_HUMAN_DECISIONS = [
  "confirm_conflict",
  "apply_intervention",
  "mark_legitimate_variant",
  "mark_resolved",
  "monitor",
  "reopen",
  "dismiss",
] as const;
export type CannibalizationHumanDecision =
  (typeof CANNIBALIZATION_HUMAN_DECISIONS)[number];

export const CANNIBALIZATION_INTERVENTION_TYPES = [
  "none",
  "redirect_301",
  "canonical",
  "differentiate_intent",
  "internal_linking",
  "noindex",
  "keep_variants",
  "monitor",
  "other",
] as const;
export type CannibalizationInterventionType =
  (typeof CANNIBALIZATION_INTERVENTION_TYPES)[number];

export const CANNIBALIZATION_CASE_TRENDS = [
  "new",
  "worsened",
  "improved",
  "stable",
  "reopened",
] as const;
export type CannibalizationCaseTrend =
  (typeof CANNIBALIZATION_CASE_TRENDS)[number];

export const CANNIBALIZATION_LOOKBACK_DAYS = 90;

export const cannibalizationReportInputSchema = z.object({
  projectId: z.string().uuid(),
  configId: z.string().uuid().optional(),
  device: z.enum(CANNIBALIZATION_DEVICES).default("all"),
  dateRange: z.enum(CANNIBALIZATION_DATE_RANGES).default("last_3_months"),
  queryFilter: z.string().trim().min(1).max(500).optional(),
  urlFilter: z.string().trim().min(1).max(2048).optional(),
  classification: z.enum(CANNIBALIZATION_CLASSIFICATIONS).optional(),
  severity: z.enum(CANNIBALIZATION_SEVERITIES).optional(),
  caseStatus: z.enum(CANNIBALIZATION_CASE_STATUSES).optional(),
  limit: z.number().int().min(1).max(500).default(100),
});

export type CannibalizationReportInput = z.input<
  typeof cannibalizationReportInputSchema
>;

export const cannibalizationHistoryListInputSchema = z.object({
  projectId: z.string().uuid(),
  configId: z.string().uuid().optional(),
  status: z.enum(CANNIBALIZATION_CASE_STATUSES).optional(),
  classification: z.enum(CANNIBALIZATION_CLASSIFICATIONS).optional(),
  queryFilter: z.string().trim().min(1).max(500).optional(),
  urlFilter: z.string().trim().min(1).max(2048).optional(),
  limit: z.number().int().min(1).max(500).default(100),
});

export const cannibalizationCaseDetailInputSchema = z.object({
  projectId: z.string().uuid(),
  caseId: z.string().uuid(),
});

export const cannibalizationCaseImpactInputSchema = z.object({
  projectId: z.string().uuid(),
  caseId: z.string().uuid(),
  reviewId: z.string().uuid().optional(),
});

export const cannibalizationReviewInputSchema = z.object({
  projectId: z.string().uuid(),
  caseId: z.string().uuid(),
  responsible: z.string().trim().min(1, "Informe o responsável").max(160),
  primaryUrl: z
    .string()
    .trim()
    .url("Informe uma URL principal válida (ex.: https://...)")
    .max(2048)
    .nullable()
    .optional(),
  suggestedAction: z
    .string()
    .trim()
    .min(1, "Informe a ação sugerida")
    .max(2000),
  interventionType: z.enum(CANNIBALIZATION_INTERVENTION_TYPES).default("none"),
  humanDecision: z.enum(CANNIBALIZATION_HUMAN_DECISIONS),
  nextStatus: z.enum(CANNIBALIZATION_CASE_STATUSES).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  reviewedAt: z.string().datetime({ offset: true }).optional(),
});

export type CannibalizationMarket = {
  configId: string | null;
  domain: string;
  locationCode: number;
  locationName: string | null;
  languageCode: string;
  countryCodeAlpha3: string | null;
  devices: "both" | "desktop" | "mobile";
};

export type CannibalizationEvidence = {
  axis: CannibalizationEvidenceAxis;
  label: string;
  detail: string;
  severity: "high" | "medium" | "low" | "info";
};

export type CannibalizationConfidence = {
  level: CannibalizationConfidenceLevel;
  score: number;
  reason: string;
};

export type CannibalizationUrlDetail = {
  url: string;
  normalizedUrl: string;
  pageRole: CannibalizationPageRole;
  variantAttributes: {
    colors: string[];
    sizes: string[];
    queryParams: string[];
  };
  gsc: {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
    impressionShare: number;
  } | null;
  rankTracking: {
    currentPosition: number | null;
    bestPosition: number | null;
    appearances: number;
    latestSeenAt: string | null;
    isLatestWinner: boolean;
  } | null;
};

export type CannibalizationCaseSummary = {
  caseId: string;
  status: CannibalizationCaseStatus;
  primaryUrl: string | null;
  responsible: string | null;
  suggestedAction: string | null;
  lastHumanDecision: CannibalizationHumanDecision | null;
  lastReviewedAt: string | null;
  resolvedAt: string | null;
  lastReopenedAt: string | null;
  reopenedCount: number;
  interventionsCount: number;
  snapshotsCount: number;
  previousClassification: CannibalizationClassification | null;
  previousSecondaryUrlShare: number | null;
  previousSwitchCount: number | null;
  trend: CannibalizationCaseTrend;
};

export type CannibalizationQueryDiagnostic = {
  id: string;
  query: string;
  market: CannibalizationMarket;
  device: CannibalizationDevice;
  classification: CannibalizationClassification;
  severity: CannibalizationSeverity;
  confidence: CannibalizationConfidence;
  isHypothesis: boolean;
  dataSource: CannibalizationDataSource;
  metrics: {
    gscTotalClicks: number | null;
    gscTotalImpressions: number | null;
    urlCount: number;
    primaryUrlShare: number | null;
    secondaryUrlShare: number | null;
    impressionSplitIndex: number | null;
    rankTrackingLatestUrl: string | null;
    rankTrackingLatestPosition: number | null;
    rankTrackingPreviousPosition: number | null;
    rankTrackingSnapshotCount: number;
    rankTrackingDistinctUrls: number;
    rankTrackingSwitchCount: number;
    rankTrackingSwitchRate: number;
    gscVsRankLeaderDivergence: boolean;
  };
  urls: CannibalizationUrlDetail[];
  evidences: CannibalizationEvidence[];
  recommendation: string;
  caseState?: CannibalizationCaseSummary | null;
};

type CannibalizationPeriodUrlPoint = {
  url: string;
  normalizedUrl: string;
  pageRole: CannibalizationPageRole;
  gscClicks: number | null;
  gscImpressions: number | null;
  gscPosition: number | null;
  impressionShare: number | null;
  rankPosition: number | null;
  rankAppearances: number | null;
  isLatestWinner: boolean;
};

export type CannibalizationPeriodEvolutionPoint = {
  snapshotId: string;
  dateRange: CannibalizationDateRange;
  windowStart: string;
  windowEnd: string;
  classification: CannibalizationClassification;
  severity: CannibalizationSeverity;
  confidenceLevel: CannibalizationConfidenceLevel;
  confidenceScore: number;
  isHypothesis: boolean;
  dataSource: CannibalizationDataSource;
  gscTotalClicks: number | null;
  gscTotalImpressions: number | null;
  urlCount: number;
  primaryUrlShare: number | null;
  secondaryUrlShare: number | null;
  rankTrackingSwitchCount: number;
  rankTrackingSnapshotCount: number;
  rankTrackingLatestUrl: string | null;
  rankTrackingLatestPosition: number | null;
  recommendation: string;
  evaluatedAt: string;
  urls: CannibalizationPeriodUrlPoint[];
};

export type CannibalizationCaseReviewEntry = {
  id: string;
  caseId: string;
  snapshotId: string | null;
  reviewerUserId: string | null;
  responsible: string;
  primaryUrl: string | null;
  suggestedAction: string;
  interventionType: CannibalizationInterventionType;
  humanDecision: CannibalizationHumanDecision;
  previousStatus: CannibalizationCaseStatus | null;
  nextStatus: CannibalizationCaseStatus;
  eventSource: "human" | "system_reopen";
  notes: string | null;
  reviewedAt: string;
};

type CannibalizationCaseRecordBase = {
  id: string;
  query: string;
  market: CannibalizationMarket;
  device: CannibalizationDevice;
  status: CannibalizationCaseStatus;
  latestClassification: CannibalizationClassification;
  latestSeverity: CannibalizationSeverity;
  latestConfidenceScore: number;
  latestIsHypothesis: boolean;
  primaryUrl: string | null;
  responsible: string | null;
  suggestedAction: string | null;
  latestHumanDecision: CannibalizationHumanDecision | null;
  lastReviewedAt: string | null;
  resolvedAt: string | null;
  lastReopenedAt: string | null;
  reopenedCount: number;
  firstDetectedAt: string;
  lastEvaluatedAt: string;
};

export type CannibalizationCaseDetail = CannibalizationCaseRecordBase & {
  projectId: string;
  caseKey: string;
  urls: Array<{
    url: string;
    normalizedUrl: string;
    pageRole: CannibalizationPageRole;
    isPrimary: boolean;
    isActiveInLatest: boolean;
    latestGscClicks: number | null;
    latestGscImpressions: number | null;
    latestGscPosition: number | null;
    latestImpressionShare: number | null;
    latestRankPosition: number | null;
    latestRankAppearances: number | null;
    firstSeenAt: string;
    lastSeenAt: string;
  }>;
  snapshots: CannibalizationPeriodEvolutionPoint[];
  reviews: CannibalizationCaseReviewEntry[];
};

export type CannibalizationCaseListItem = CannibalizationCaseRecordBase & {
  urlCount: number;
  urls: string[];
  snapshotsCount: number;
  interventionsCount: number;
  previousClassification: CannibalizationClassification | null;
  trend: CannibalizationCaseTrend;
};

export type CannibalizationPeriodSummaryRow = {
  dateRange: CannibalizationDateRange;
  windowStart: string;
  windowEnd: string;
  casesCount: number;
  probableConflictCount: number;
  duplicationCount: number;
  legitimateVariantCount: number;
  inconclusiveCount: number;
  avgConfidenceScore: number | null;
};

export type CannibalizationHistoryOverview = {
  projectId: string;
  statusCounts: Record<CannibalizationCaseStatus, number>;
  totalCases: number;
  totalInterventions: number;
  totalReopenings: number;
  periodEvolution: CannibalizationPeriodSummaryRow[];
  cases: CannibalizationCaseListItem[];
};

export type CannibalizationReport = {
  projectId: string;
  dateRange: CannibalizationDateRange;
  lookbackDays: number;
  gscStatus: CannibalizationGscStatus;
  markets: CannibalizationMarket[];
  selectedConfigId: string | null;
  summary: CannibalizationSummary;
  health: CannibalizationHealth;
  coverage: CannibalizationCoverage;
  totalMatchingCount: number;
  items: CannibalizationQueryDiagnostic[];
  limitations: string[];
};
