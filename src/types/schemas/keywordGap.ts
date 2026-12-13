import { z } from "zod";

export const KEYWORD_GAP_DEVICES = ["all", "desktop", "mobile"] as const;
export type KeywordGapDevice = (typeof KEYWORD_GAP_DEVICES)[number];

export const KEYWORD_GAP_FILTERS = [
  "all",
  "missing",
  "weak",
  "shared",
  "exclusive",
] as const;
export type KeywordGapFilter = (typeof KEYWORD_GAP_FILTERS)[number];

export const KEYWORD_GAP_CATEGORIES = [
  "missing",
  "weak",
  "shared",
  "exclusive",
] as const;
export type KeywordGapCategory = (typeof KEYWORD_GAP_CATEGORIES)[number];

export const KEYWORD_GAP_SOURCES = [
  "dataforseo_ranked_keywords",
  "gsc",
  "rank_tracking",
] as const;
export type KeywordGapSource = (typeof KEYWORD_GAP_SOURCES)[number];

export const KEYWORD_GAP_SAMPLE_STATUSES = [
  "complete",
  "partial",
  "none",
] as const;
export type KeywordGapSampleStatus =
  (typeof KEYWORD_GAP_SAMPLE_STATUSES)[number];

export const KEYWORD_GAP_CELL_STATUSES = [
  "ranked",
  "proven_absent",
  "incomplete_sample",
] as const;
export type KeywordGapCellStatus = (typeof KEYWORD_GAP_CELL_STATUSES)[number];

export const keywordGapInputSchema = z.object({
  projectId: z.string().uuid(),
  targetDomain: z.string().trim().min(1).max(255).optional(),
  competitorDomains: z
    .array(z.string().trim().min(1).max(255))
    .max(5)
    .optional(),
  locationCode: z.number().int().positive().optional(),
  languageCode: z.string().trim().min(2).max(16).optional(),
  device: z.enum(KEYWORD_GAP_DEVICES).default("all"),
  gapFilter: z.enum(KEYWORD_GAP_FILTERS).default("all"),
  minWeakDelta: z.number().int().min(1).max(100).default(5),
  queryFilter: z.string().trim().min(1).max(500).optional(),
  allowDataforseoFetch: z.boolean().default(false),
  limit: z.number().int().min(1).max(500).default(200),
});

export type KeywordGapDomainProfile = {
  domain: string;
  isTarget: boolean;
  sampleStatus: KeywordGapSampleStatus;
  loadedKeywordsCount: number;
  totalAvailableCount: number | null;
  sourcesUsed: KeywordGapSource[];
};

export type KeywordGapCell = {
  domain: string;
  status: KeywordGapCellStatus;
  position: number | null;
  url: string | null;
  source: KeywordGapSource | null;
};

export type KeywordGapRow = {
  keyword: string;
  category: KeywordGapCategory;
  absenceCertainty: "proven_absent" | "incomplete_sample" | "mixed" | null;
  searchVolume: number | null;
  cpc: number | null;
  keywordDifficulty: number | null;
  targetPosition: number | null;
  targetUrl: string | null;
  targetSource: KeywordGapSource | null;
  targetStatus: KeywordGapCellStatus;
  bestRivalDomain: string | null;
  bestRivalPosition: number | null;
  bestRivalUrl: string | null;
  bestRivalSource: KeywordGapSource | null;
  positionDelta: number | null;
  rivalsRankingCount: number;
  rivals: KeywordGapCell[];
};

export type KeywordGapSummary = {
  totalKeywords: number;
  missingCount: number;
  provenMissingCount: number;
  incompleteSampleMissingCount: number;
  weakCount: number;
  sharedCount: number;
  exclusiveCount: number;
};

export type KeywordGapReport = {
  projectId: string;
  targetDomain: string | null;
  competitorDomains: string[];
  savedCompetitors: Array<{ domain: string; name: string | null }>;
  hasMinimumCompetitors: boolean;
  locationCode: number;
  languageCode: string;
  device: KeywordGapDevice;
  minWeakDelta: number;
  domainProfiles: KeywordGapDomainProfile[];
  summary: KeywordGapSummary;
  totalMatchingCount: number;
  items: KeywordGapRow[];
  limitations: string[];
};
