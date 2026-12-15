import { z } from "zod";

export const ACTION_PLAN_KINDS = [
  "ai_citation",
  "search_ctr",
  "search_top10",
  "cannibalization",
  "technical",
] as const;
export type ActionPlanKind = (typeof ACTION_PLAN_KINDS)[number];

export const ACTION_PLAN_STATUSES = [
  "todo",
  "queued",
  "in_progress",
  "done",
  "dismissed",
] as const;
export type ActionPlanStatus = (typeof ACTION_PLAN_STATUSES)[number];

/** competing: cannibalization rival; cited: competitor cited by AI; affected: page with an audit issue. */
export type ActionPlanUrlRole = "competing" | "cited" | "affected";

export const actionPlanListInputSchema = z.object({
  projectId: z.string().min(1),
  kind: z.enum(ACTION_PLAN_KINDS).optional(),
  status: z.array(z.enum(ACTION_PLAN_STATUSES)).max(5).optional(),
  limit: z.number().int().min(1).max(100).default(50),
  cursor: z.number().int().min(0).default(0),
});
export type ActionPlanListInput = z.infer<typeof actionPlanListInputSchema>;

export const actionPlanRefreshInputSchema = z.object({
  projectId: z.string().min(1),
});

export const actionPlanSetStatusBaseSchema = z.object({
  projectId: z.string().min(1),
  itemIds: z.array(z.string().min(1)).min(1).max(50).optional(),
  numbers: z.array(z.number().int().min(1)).min(1).max(50).optional(),
  status: z.enum(ACTION_PLAN_STATUSES),
  queuedRef: z.string().trim().max(200).nullish(),
});
export const actionPlanSetStatusInputSchema =
  actionPlanSetStatusBaseSchema.refine((v) => v.itemIds || v.numbers, {
    message: "Provide itemIds or numbers.",
  });
export type ActionPlanSetStatusInput = z.infer<
  typeof actionPlanSetStatusInputSchema
>;

/** One item produced by an analysis before it is stored. */
export type ActionPlanCandidate = {
  kind: ActionPlanKind;
  /** Query, prompt or issue identity; the key is built from kind + URL + this. */
  identity: string;
  title: string;
  action: string;
  targetUrl: string | null;
  term: string | null;
  evidence: string;
  position: number | null;
  impressions: number | null;
  clicks: number | null;
  ctr: number | null;
  score: number;
  urls: { url: string; role: ActionPlanUrlRole; label: string | null }[];
};

export type ActionPlanResultDelta = {
  measuredAt: string;
  position: { before: number | null; now: number | null };
  ctr: { before: number | null; now: number | null };
  clicks: { before: number | null; now: number | null };
};

export type ActionPlanItem = {
  id: string;
  /** Short per-project number (#12); stable and never reused. */
  number: number;
  kind: ActionPlanKind;
  title: string;
  action: string;
  targetUrl: string | null;
  term: string | null;
  evidence: string;
  position: number | null;
  impressions: number | null;
  clicks: number | null;
  ctr: number | null;
  score: number;
  status: ActionPlanStatus;
  queuedRef: string | null;
  urls: { url: string; role: ActionPlanUrlRole; label: string | null }[];
  createdAt: string;
  statusChangedAt: string | null;
  doneAt: string | null;
  /** Present for items done at least 14 days ago with a Search Console URL. */
  resultDelta: ActionPlanResultDelta | null;
};

export type ActionPlanSourceStatus = "ready" | "not_connected" | "unavailable";

export type ActionPlanRefreshResult = {
  refreshedAt: string;
  sources: Record<ActionPlanKind, ActionPlanSourceStatus>;
  added: number;
  updated: number;
  autoDismissed: number;
  /** Sources that failed or are not connected; the others were still used. */
  notes: string[];
};

export type ActionPlanList = {
  items: ActionPlanItem[];
  totalCount: number;
  nextCursor: number | null;
  counts: {
    byKind: Record<ActionPlanKind, number>;
    byStatus: Record<ActionPlanStatus, number>;
  };
};
