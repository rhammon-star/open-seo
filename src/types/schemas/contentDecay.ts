import { z } from "zod";

export const contentDecayInputSchema = z.object({
  projectId: z.string().min(1),
});

export type DecayCause = "lost_position" | "ctr_dropped" | "less_demand";

export type DecayQuery = {
  query: string;
  clicksBefore: number;
  clicksNow: number;
};

export type DecayPage = {
  url: string;
  clicksBefore: number;
  clicksNow: number;
  /** Negative: -39 means 39% fewer clicks. */
  changePercent: number;
  clicksLost: number;
  positionBefore: number;
  positionNow: number;
  cause: DecayCause;
  /** First week (YYYY-MM-DD) of the latest sustained drop. */
  startedAt: string;
  /** Weekly clicks over the current period, oldest first. */
  weekly: { weekStart: string; clicks: number }[];
  /** Average weekly clicks in the previous period. */
  baselineWeekly: number;
  topLostQueries: DecayQuery[];
};

export type ContentDecay = {
  status: "ready" | "not_connected" | "unavailable";
  period: { start: string; end: string };
  pages: DecayPage[];
};
