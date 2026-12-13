import { z } from "zod";
import { aiEngineSchema } from "@/types/schemas/ai-visibility";

const MAX_PERIOD_DAYS = 400;
const DAY_MS = 86_400_000;
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const searchOverviewInputSchema = z
  .object({
    projectId: z.string().uuid(),
    startDate: dateSchema,
    endDate: dateSchema,
    /** Applies to AI answers only. */
    engine: aiEngineSchema.optional(),
    /** Applies to rank tracking and Search Console only. */
    device: z.enum(["desktop", "mobile"]).optional(),
    /** Collection market. Applies to AI runs and rank tracking only. */
    locationCode: z.number().int().positive().optional(),
  })
  .refine(
    ({ startDate, endDate }) => {
      const days = (Date.parse(endDate) - Date.parse(startDate)) / DAY_MS + 1;
      return Number.isFinite(days) && days >= 1 && days <= MAX_PERIOD_DAYS;
    },
    { message: "Período inválido (1 a 400 dias).", path: ["endDate"] },
  );

export type SearchOverviewInput = z.infer<typeof searchOverviewInputSchema>;

export type SearchOverviewUnit = "percent" | "count" | "position";
/** What the number really is, so estimates are never read as clicks or sessions. */
export type SearchOverviewMeasure =
  | "estimate"
  | "clicks"
  | "impressions"
  | "sessions"
  | "count";
export type SearchOverviewSource =
  | "ai_visibility"
  | "rank_tracking"
  | "google_search_console"
  | "google_analytics"
  | "backlinks_snapshot";
export type SearchOverviewCoverageStatus =
  | "complete"
  | "partial"
  | "missing"
  | "not_connected"
  | "error";

export type SearchOverviewCoverage = {
  status: SearchOverviewCoverageStatus;
  observed: number;
  expected: number | null;
  note: string | null;
};

export type SearchOverviewIndicator = {
  key: string;
  label: string;
  value: number | null;
  /** Null when the previous period has no base. */
  previous: number | null;
  change: number | null;
  unit: SearchOverviewUnit;
  measure: SearchOverviewMeasure;
  source: SearchOverviewSource;
  /** Date of the newest data behind the value. */
  asOf: string | null;
  coverage: SearchOverviewCoverage;
};

export type SearchOverviewPositionBands = {
  top3: number;
  top4to10: number;
  top11to20: number;
  over20: number;
  notFound: number;
  /** Tracked keywords without a row; never counted as a drop. */
  notChecked: number;
};

export type SearchOverview = {
  period: {
    startDate: string;
    endDate: string;
    previousStartDate: string;
    previousEndDate: string;
  };
  cards: SearchOverviewIndicator[];
  series: {
    aiVisibility: Array<{
      date: string;
      answers: number;
      mentions: number;
      visibility: number | null;
    }>;
    rankBands: Array<{ date: string } & SearchOverviewPositionBands>;
  };
  /** Point-in-time readings, kept apart from the series. */
  snapshots: {
    positionBands: {
      asOf: string | null;
      bands: SearchOverviewPositionBands;
    } | null;
    backlinks: {
      asOf: string;
      backlinks: number | null;
      referringDomains: number | null;
    } | null;
  };
  countries: Array<{
    country: string;
    clicks: number;
    impressions: number;
    ctr: number | null;
    /** Search Console average position, not the monitored one. */
    averagePosition: number | null;
  }>;
  aiMarkets: Array<{
    locationCode: number;
    languageCode: string;
    answers: number;
    mentions: number;
    visibility: number | null;
  }>;
  aiEngines: Array<{
    engine: z.infer<typeof aiEngineSchema>;
    answers: number;
    mentions: number;
    visibility: number | null;
  }>;
  citedSources: {
    distinctUrls: number;
    domains: Array<{ domain: string; urls: number; citations: number }>;
  };
};
