import { z } from "zod";

export const onPageInputSchema = z.object({
  projectId: z.string().uuid(),
  auditId: z.string().min(1).max(100),
  pageUrl: z.string().trim().url().max(4096),
  keyword: z.string().trim().min(1).max(500),
  locationCode: z.number().int().positive().optional(),
  languageCode: z.string().trim().min(2).max(16).optional(),
  locationName: z.string().trim().min(1).max(255).optional(),
});

export type OnPageInput = z.infer<typeof onPageInputSchema>;

export const ON_PAGE_SIGNALS = [
  "title",
  "h1",
  "content",
  "internal_links",
  "backlinks",
] as const;

export type OnPageSignal = (typeof ON_PAGE_SIGNALS)[number];

export type OnPageRecommendation = {
  signal: OnPageSignal;
  /** What was observed on the audited page and on the reference pages. */
  evidence: string;
  /** Top-10 page used as reference, null when none could be used. */
  referenceUrl: string | null;
  referenceRank: number | null;
  /** What was NOT read, so the evidence is not over-interpreted. */
  coverageLimit: string;
  action: string;
  /** "gap" = action needed; "ok" = nothing to fix; "unknown" = no evidence. */
  status: "gap" | "ok" | "unknown";
};

export type OnPageAnalysis = {
  pageUrl: string;
  keyword: string;
  serpCovered: number;
  recommendations: OnPageRecommendation[];
  notes: string[];
};
