import { z } from "zod";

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
  limit: z.number().int().min(1).max(500).default(100),
});

export type CannibalizationReportInput = z.input<
  typeof cannibalizationReportInputSchema
>;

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
};

export type CannibalizationGscStatus = {
  connected: boolean;
  reason: "connected" | "not_connected" | "grant_error";
  siteUrl: string | null;
  range: {
    startDate: string;
    endDate: string;
  } | null;
};

export type CannibalizationSummary = {
  totalAnalyzed: number;
  probableConflictCount: number;
  duplicationCount: number;
  legitimateVariantCount: number;
  inconclusiveCount: number;
  hypothesisCount: number;
};

export type CannibalizationHealthStatus =
  | "healthy"
  | "warning"
  | "critical"
  | "unavailable";

export type CannibalizationHealth = {
  available: boolean;
  status: CannibalizationHealthStatus;
  score: number | null;
  formula: string;
  substitutedFormula: string | null;
  evaluableQueriesCount: number;
  probableConflictQueriesCount: number;
  duplicationQueriesCount: number;
  legitimateVariantQueriesCount: number;
  inconclusiveQueriesCount: number;
  affectedQueriesCount: number;
  affectedUrlsCount: number;
  probableConflictUrlsCount: number;
};

export type CannibalizationCoverage = {
  totalAnalyzedQueriesCount: number;
  totalObservedUrlsCount: number;
  evaluableQueriesCount: number;
  gscQueriesCount: number;
  gscMultiUrlQueriesCount: number;
  trackedKeywordsCount: number;
  bothSourcesQueriesCount: number;
  gscOnlyQueriesCount: number;
  rankOnlyQueriesCount: number;
  coverageRatio: number | null;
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
