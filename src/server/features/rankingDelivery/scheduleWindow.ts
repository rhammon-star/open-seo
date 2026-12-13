import type { RankingAlertFrequency } from "@/types/schemas/rankingSubscriptions";

const DAY_MS = 24 * 60 * 60 * 1000;
const CLOCK_SKEW_TOLERANCE_MS = 5 * 60 * 1000;
const MAX_DAILY_RUN_AGE_MS = 48 * 60 * 60 * 1000;
const MAX_WEEKLY_RUN_AGE_MS = 8 * DAY_MS;

type LocalClock = {
  localDate: string;
  hour: number;
  isoWeekday: number;
  isoWeekKey: string;
};

type ScheduleWindowEvaluation =
  | {
      due: true;
      localDate: string;
      periodKey: string;
    }
  | {
      due: false;
      reason: "invalid_timezone" | "wrong_weekday" | "before_send_hour";
      localDate: string | null;
      periodKey: string | null;
    };

function computeIsoWeekKey(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const isoYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(
    ((date.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7,
  );
  return `${isoYear}-W${String(weekNo).padStart(2, "0")}`;
}

function resolveLocalClock(now: Date, timezone: string): LocalClock | null {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
  } catch {
    return null;
  }

  const map = new Map(parts.map((part) => [part.type, part.value]));
  const yearStr = map.get("year");
  const monthStr = map.get("month");
  const dayStr = map.get("day");
  const hourStr = map.get("hour");
  if (!yearStr || !monthStr || !dayStr || !hourStr) return null;

  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const hour = Number(hourStr) % 24;
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    !Number.isInteger(hour)
  ) {
    return null;
  }

  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const isoWeekday = utcDay === 0 ? 7 : utcDay;
  return {
    localDate: `${yearStr}-${monthStr}-${dayStr}`,
    hour,
    isoWeekday,
    isoWeekKey: computeIsoWeekKey(year, month, day),
  };
}

/**
 * Checks whether a subscription is due inside its local delivery window.
 *
 * Deliveries stay eligible from `sendHour` until local midnight so transient
 * provider errors can retry on subsequent 5-minute ticks. Crossing midnight
 * rolls to a new local day (`before_send_hour` or `wrong_weekday`), preventing
 * late overnight catch-up sends.
 */
export function evaluateScheduleWindow(
  subscription: {
    frequency: RankingAlertFrequency;
    timezone: string;
    sendHour: number;
    weeklyDay: number;
  },
  now: Date,
): ScheduleWindowEvaluation {
  const clock = resolveLocalClock(now, subscription.timezone);
  if (!clock) {
    return {
      due: false,
      reason: "invalid_timezone",
      localDate: null,
      periodKey: null,
    };
  }

  const periodKey =
    subscription.frequency === "weekly" ? clock.isoWeekKey : clock.localDate;

  if (
    subscription.frequency === "weekly" &&
    clock.isoWeekday !== subscription.weeklyDay
  ) {
    return {
      due: false,
      reason: "wrong_weekday",
      localDate: clock.localDate,
      periodKey,
    };
  }

  if (clock.hour < subscription.sendHour) {
    return {
      due: false,
      reason: "before_send_hour",
      localDate: clock.localDate,
      periodKey,
    };
  }

  return {
    due: true,
    localDate: clock.localDate,
    periodKey,
  };
}

export function parseUtcTimestampMs(timestamp: string): number {
  const trimmed = timestamp.trim();
  const iso = trimmed.includes("T") ? trimmed : `${trimmed.replace(" ", "T")}Z`;
  return new Date(iso).getTime();
}

export function isRunFreshForFrequency(
  runStartedAt: string,
  frequency: RankingAlertFrequency,
  now: Date,
): boolean {
  const runMs = parseUtcTimestampMs(runStartedAt);
  if (Number.isNaN(runMs)) return false;
  const nowMs = now.getTime();
  if (runMs > nowMs + CLOCK_SKEW_TOLERANCE_MS) return false;
  const maxAgeMs =
    frequency === "weekly" ? MAX_WEEKLY_RUN_AGE_MS : MAX_DAILY_RUN_AGE_MS;
  return nowMs - runMs <= maxAgeMs;
}

/**
 * Deterministic provider idempotency key (<= 48 ASCII chars, within Loops'
 * 100-char limit) scoped to (user, project, frequency, periodKey). Retries of
 * the same period reuse the exact same key so the provider deduplicates replays.
 */
export async function buildProviderIdempotencyKey(input: {
  userId: string;
  projectId: string;
  frequency: RankingAlertFrequency;
  periodKey: string;
}): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${input.userId}\0${input.projectId}`),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  )
    .join("")
    .slice(0, 32);
  const freqPrefix = input.frequency === "weekly" ? "w" : "d";
  return `rd:${freqPrefix}:${input.periodKey}:${hex}`;
}
