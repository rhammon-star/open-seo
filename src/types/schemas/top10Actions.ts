import { z } from "zod";

export const top10ActionsInputSchema = z.object({
  projectId: z.string().min(1),
});

export type Top10ActionSource = "gsc" | "rank_tracker" | "ai";

/** One suggested action; nothing is published or applied automatically. */
export type Top10Action = {
  /** Intent key: actions for the same intent and kind merge into one. */
  key: string;
  kind: "reach_top10" | "earn_ai_citation";
  sources: Top10ActionSource[];
  query: string | null;
  prompt: { id: string; text: string } | null;
  url: string | null;
  evidence: string[];
  /** 0-100: closeness to the Top 10, observed demand, commercial term, existing page. */
  priority: number;
  commercial: boolean;
  measure: { metric: string; at28: string; at56: string };
};

export type Top10Move = {
  source: "gsc" | "rank_tracker";
  query: string;
  url: string | null;
  before: number | null;
  after: number | null;
};

export type Top10Weekly = {
  generatedAt: string;
  market: { locationCode: number; languageCode: string };
  data: {
    gsc: "ready" | "not_connected" | "unavailable";
    rankTracker: "ready" | "none";
    ai: "ready" | "none";
  };
  /** Missing or partial inputs the actions could not use. */
  notes: string[];
  /** Up to five actions per URL, best first; `url: null` means a new page. */
  groups: { url: string | null; actions: Top10Action[] }[];
  gains: Top10Move[];
  losses: Top10Move[];
  citedSources: {
    url: string;
    domain: string;
    brand: string;
    answers: number;
  }[];
};
