import { z } from "zod";

export const GOOGLE_AI_SEARCH_RANGES = [
  "last_7_days",
  "last_28_days",
  "last_3_months",
] as const;
export type GoogleAiSearchRange = (typeof GOOGLE_AI_SEARCH_RANGES)[number];

export const googleAiSearchInputSchema = z.object({
  projectId: z.string().min(1),
  dateRange: z.enum(GOOGLE_AI_SEARCH_RANGES).default("last_28_days"),
});
