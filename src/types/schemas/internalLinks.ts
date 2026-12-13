import { z } from "zod";

export const internalLinksInputSchema = z.object({
  projectId: z.string().uuid(),
  auditId: z.string().min(1).max(100),
  /** Target terms; empty = the project's saved keywords. */
  terms: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
});

export type InternalLinksInput = z.infer<typeof internalLinksInputSchema>;

export type InternalLinkSuggestion = {
  term: string;
  sourceUrl: string;
  sourceTitle: string | null;
  targetUrl: string;
  targetTitle: string | null;
  anchor: string;
  /** Why this edge: which signals matched, read from stored audit data. */
  justification: string;
};

export type InternalLinksAnalysis = {
  terms: string[];
  suggestions: InternalLinkSuggestion[];
  /** Terms with no indexable destination found among the crawled pages. */
  unmatchedTerms: string[];
  notes: string[];
};
