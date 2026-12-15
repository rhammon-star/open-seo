import { z } from "zod";

export const ctrCurveInputSchema = z.object({
  projectId: z.string().min(1),
  /** reference: public CTR study; own: the site's own average per position. */
  curve: z.enum(["reference", "own"]).default("reference"),
});
export type CtrCurveInput = z.infer<typeof ctrCurveInputSchema>;

export type CtrCurvePoint = {
  position: number;
  impressions: number;
  clicks: number;
  /** Real CTR (0-1), null without impressions. */
  ctr: number | null;
  /** Expected CTR (0-1) from the chosen curve. */
  expected: number;
};

export type CtrCurveUnderperformer = {
  url: string;
  topQuery: string;
  position: number;
  impressions: number;
  clicks: number;
  ctr: number;
  expectedCtr: number;
  lostClicks: number;
  /** Page under a path the project declared non-commercial (083). */
  nonCommercial: boolean;
};

export type CtrCurveReport = {
  status: "ready" | "not_connected" | "unavailable";
  curve: "reference" | "own";
  summary: {
    queries: number;
    impressions: number;
    clicks: number;
    ctr: number | null;
  };
  points: CtrCurvePoint[];
  underperformers: CtrCurveUnderperformer[];
};
