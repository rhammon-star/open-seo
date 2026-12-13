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

export const AUDIENCE_METRICS = [
  "unique_visitors",
  "avg_visit_duration",
  "pages_per_visit",
  "bounce_rate",
  "audience_overlap",
  "journey",
] as const;
export type AudienceMetric = (typeof AUDIENCE_METRICS)[number];

/** Raw measurement from a licensed multichannel source. `null` = not reported
 * (distinct from a measured 0). `sampleVisits` guards small samples. */
export type AudienceSourceRow = {
  domain: string;
  source: string;
  period: string;
  sampleVisits: number | null;
  values: Partial<Record<AudienceMetric, number | null>>;
};

export type AudienceCellStatus =
  | "measured"
  | "zero"
  | "missing"
  | "small_sample"
  | "unavailable"
  | "not_comparable";

export type AudienceCell = {
  metric: AudienceMetric;
  status: AudienceCellStatus;
  value: number | null;
};
