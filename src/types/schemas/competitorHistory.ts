import { z } from "zod";
import {
  KEYWORD_GAP_DEVICES,
  KEYWORD_GAP_SOURCES,
} from "@/types/schemas/keywordGap";

export const COMPETITOR_SERIES_SOURCES = [
  ...KEYWORD_GAP_SOURCES,
  "unknown",
] as const;
export type CompetitorSeriesSource = (typeof COMPETITOR_SERIES_SOURCES)[number];

// ranked: found at `position`; not_ranked: the collection was complete and the
// domain is absent; collection_failed: the sample was incomplete or missing, so
// the absence proves nothing.
export const COMPETITOR_SERIES_STATUSES = [
  "ranked",
  "not_ranked",
  "collection_failed",
] as const;
export type CompetitorSeriesStatus =
  (typeof COMPETITOR_SERIES_STATUSES)[number];

export const COMPETITOR_CHANGE_KINDS = [
  "entered",
  "exited",
  "moved",
  "url_changed",
  "collection_failed",
  "unknown",
] as const;
export type CompetitorChangeKind = (typeof COMPETITOR_CHANGE_KINDS)[number];

const isoDateSchema = z.iso.date();

/**
 * Snapshots a comparable competitor series from already-obtained 021 gap data
 * (cache, GSC, rank tracking) and compatible tracker history — never triggers
 * paid DataForSEO calls. Repeating on the same day overwrites idempotently.
 */
export const captureCompetitorSeriesInputSchema = z.object({
  projectId: z.string().uuid(),
  targetDomain: z.string().trim().min(1).max(255).optional(),
  competitorDomains: z
    .array(z.string().trim().min(1).max(255))
    .max(5)
    .optional(),
  locationCode: z.number().int().positive().optional(),
  languageCode: z.string().trim().min(2).max(16).optional(),
  device: z.enum(KEYWORD_GAP_DEVICES).default("all"),
  capturedDate: isoDateSchema.optional(),
  includeTrackerHistory: z.boolean().default(true),
  limit: z.number().int().min(1).max(500).default(500),
});

export const competitorSeriesOverviewInputSchema = z.object({
  projectId: z.string().uuid(),
  locationCode: z.number().int().positive().optional(),
  languageCode: z.string().trim().min(2).max(16).optional(),
  device: z.enum(KEYWORD_GAP_DEVICES).default("all"),
});

export const competitorSeriesChangesInputSchema = z
  .object({
    projectId: z.string().uuid(),
    fromDate: isoDateSchema,
    toDate: isoDateSchema,
    locationCode: z.number().int().positive().optional(),
    languageCode: z.string().trim().min(2).max(16).optional(),
    device: z.enum(KEYWORD_GAP_DEVICES).default("all"),
    domains: z.array(z.string().trim().min(1).max(255)).max(10).optional(),
    tagId: z.string().uuid().optional(),
    limit: z.number().int().min(1).max(1000).default(500),
  })
  .refine((data) => data.fromDate <= data.toDate, {
    message: "fromDate must be on or before toDate",
    path: ["toDate"],
  });

export type CompetitorChangeDisplayCategory =
  | "gain"
  | "loss"
  | "entered"
  | "exited"
  | "url_changed"
  | "collection_failed"
  | "unknown";

export type CompetitorDomainOption = {
  domain: string;
  isTarget: boolean;
  label: string | null;
};

export type CompetitorTermGroupOption = {
  id: string;
  name: string;
  color: string | null;
  keywordCount: number;
};

export type CompetitorSeriesOverview = {
  locationCode: number;
  languageCode: string;
  device: (typeof KEYWORD_GAP_DEVICES)[number];
  targetDomain: string | null;
  dates: string[];
  domains: CompetitorDomainOption[];
  termGroups: CompetitorTermGroupOption[];
};

export type CompetitorSeriesChange = {
  domain: string;
  keyword: string;
  kind: CompetitorChangeKind;
  fromStatus: CompetitorSeriesStatus | null;
  toStatus: CompetitorSeriesStatus | null;
  fromPosition: number | null;
  toPosition: number | null;
  /** toPosition - fromPosition; negative = improved (moved up). */
  positionDelta: number | null;
  fromUrl: string | null;
  toUrl: string | null;
  fromSource: CompetitorSeriesSource | null;
  toSource: CompetitorSeriesSource | null;
  source: CompetitorSeriesSource;
};
