import { z } from "zod";

export const RANKING_ALERT_FREQUENCIES = ["daily", "weekly"] as const;
export type RankingAlertFrequency = (typeof RANKING_ALERT_FREQUENCIES)[number];

export const RANKING_ALERT_DELIVERY_STATUSES = [
  "pending",
  "sending",
  "sent",
  "skipped",
  "failed",
  "cancelled",
] as const;
export type RankingAlertDeliveryStatus =
  (typeof RANKING_ALERT_DELIVERY_STATUSES)[number];

export const DEFAULT_RANKING_ALERT_TIMEZONE = "America/Sao_Paulo";

/** Defaults shown before a user opts in. Alerts are off until explicitly enabled. */
export const DEFAULT_RANKING_ALERT_PREFERENCES = {
  enabled: false,
  frequency: "daily",
  timezone: DEFAULT_RANKING_ALERT_TIMEZONE,
  sendHour: 8,
  weeklyDay: 1,
  minPositionChange: 3,
} as const satisfies {
  enabled: boolean;
  frequency: RankingAlertFrequency;
  timezone: string;
  sendHour: number;
  weeklyDay: number;
  minPositionChange: number;
};

function isIanaTimezone(value: string): boolean {
  try {
    return Boolean(new Intl.DateTimeFormat("en-US", { timeZone: value }));
  } catch {
    return false;
  }
}

const projectIdSchema = z.string().min(1);

export const rankingSubscriptionProjectInputSchema = z.object({
  projectId: projectIdSchema,
});

export const rankingSubscriptionPreferencesSchema = z.object({
  enabled: z.boolean(),
  frequency: z.enum(RANKING_ALERT_FREQUENCIES),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine(isIanaTimezone, "Fuso horário inválido."),
  /** Local hour (0-23) in `timezone` at which the summary is due. */
  sendHour: z.number().int().min(0).max(23),
  /** ISO weekday (1 = Monday … 7 = Sunday). Only used for weekly summaries. */
  weeklyDay: z.number().int().min(1).max(7),
  /** Minimum absolute position change for a keyword to count as a movement. */
  minPositionChange: z.number().int().min(1).max(100),
});

export type RankingSubscriptionPreferences = z.infer<
  typeof rankingSubscriptionPreferencesSchema
>;

export const saveRankingSubscriptionInputSchema =
  rankingSubscriptionPreferencesSchema.extend({ projectId: projectIdSchema });
