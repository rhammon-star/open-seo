export const TRAFFIC_CHANNELS = [
  "total_visits",
  "organic",
  "paid",
  "direct",
  "social",
  "referral",
] as const;
export type TrafficChannel = (typeof TRAFFIC_CHANNELS)[number];

export type TrafficChannelStatus =
  | "estimated"
  | "small_sample"
  | "no_estimate"
  | "unavailable";

export type TrafficEstimateKind =
  | "organic_search_etv"
  | "paid_search_etv"
  | "total_visits"
  | "channel_visits";

export type TrafficChannelMetric = {
  channel: TrafficChannel;
  status: TrafficChannelStatus;
  /** Numeric estimate only when `status === "estimated"`; never extrapolated. */
  value: number | null;
  estimateKind: TrafficEstimateKind;
  source: string;
  updatedAt: string | null;
  keywordsCount: number | null;
  uncertaintyNote: string;
};
