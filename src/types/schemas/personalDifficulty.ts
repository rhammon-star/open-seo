import { z } from "zod";

export const PERSONAL_DIFFICULTY_FACTOR_KEYS = [
  "current_position",
  "relative_backlink_strength",
  "topical_relevance",
] as const;

export type PersonalDifficultyFactorKey =
  (typeof PERSONAL_DIFFICULTY_FACTOR_KEYS)[number];

export type PersonalDifficultyConfidenceLevel = "high" | "medium" | "low";

export const personalDifficultySerpItemSchema = z.object({
  rank: z.number().int().min(1),
  title: z.string().max(1000).default(""),
  url: z.string().max(4096).default(""),
  domain: z.string().max(255).default(""),
  description: z.string().max(2000).default(""),
  referringDomains: z.number().min(0).nullable().default(null),
  backlinks: z.number().min(0).nullable().default(null),
});

export type PersonalDifficultySerpItem = z.infer<
  typeof personalDifficultySerpItemSchema
>;

export const personalDifficultyInputSchema = z.object({
  projectId: z.string().uuid(),
  keyword: z.string().trim().min(1).max(500),
  targetDomain: z.string().trim().min(1).max(255).optional(),
  locationCode: z.number().int().positive().optional(),
  languageCode: z.string().trim().min(2).max(16).optional(),
  locationName: z.string().trim().min(1).max(255).optional(),
  generalKd: z.number().min(0).max(100).nullable().optional(),
  serpItems: z.array(personalDifficultySerpItemSchema).max(100).optional(),
});

export const personalDifficultyCompareInputSchema = z.object({
  projectId: z.string().uuid(),
  keyword: z.string().trim().min(1).max(500),
  primaryDomain: z.string().trim().min(1).max(255).optional(),
  comparisonDomain: z.string().trim().min(1).max(255),
  locationCode: z.number().int().positive().optional(),
  languageCode: z.string().trim().min(2).max(16).optional(),
  locationName: z.string().trim().min(1).max(255).optional(),
  generalKd: z.number().min(0).max(100).nullable().optional(),
  serpItems: z.array(personalDifficultySerpItemSchema).max(100).optional(),
});

export type PersonalDifficultyFactor = {
  key: PersonalDifficultyFactorKey;
  label: string;
  available: boolean;
  weight: number;
  effectiveWeight: number;
  score: number | null;
  summary: string;
  source: string;
};

export type PersonalDifficultyCoverage = {
  availableFactorsCount: number;
  totalFactorsCount: number;
  weightCoverageRatio: number;
  sourcesUsed: string[];
  top10SampleSize: number;
};

export type PersonalDifficultyEstimate = {
  projectId: string;
  keyword: string;
  targetDomain: string | null;
  generalKd: number | null;
  available: boolean;
  personalizedDifficulty: number | null;
  hiddenReason: string | null;
  confidence: {
    level: PersonalDifficultyConfidenceLevel;
    score: number;
    reason: string;
  };
  coverage: PersonalDifficultyCoverage;
  factors: PersonalDifficultyFactor[];
  limitations: string[];
};

export type PersonalDifficultyComparison = {
  projectId: string;
  keyword: string;
  generalKd: number | null;
  primary: PersonalDifficultyEstimate;
  comparison: PersonalDifficultyEstimate;
  delta: number | null;
};
