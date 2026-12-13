import { sort } from "remeda";
import type { SearchOverviewPeriod } from "@/types/schemas/dashboard";
import type {
  SearchOverview,
  SearchOverviewIndicator,
} from "@/types/schemas/searchOverview";
const DAY_MS = 86_400_000;
export const MAX_BACKEND_PERIOD_DAYS = 400;

export const PERIOD_OPTIONS: ReadonlyArray<{
  value: SearchOverviewPeriod;
  label: string;
  requestedDays: number;
}> = [
  { value: "1M", label: "1M", requestedDays: 30 },
  { value: "6M", label: "6M", requestedDays: 180 },
  { value: "1A", label: "1A", requestedDays: 365 },
  { value: "2A", label: "2A", requestedDays: 730 },
  { value: "all", label: "Tempo total", requestedDays: 730 },
];

interface ResolvedOverviewPeriod {
  period: SearchOverviewPeriod;
  startDate: string;
  endDate: string;
  appliedDays: number;
  clamped: boolean;
}

function toIsoDateUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Resolves the UI period preset into inclusive YYYY-MM-DD dates compatible
 * with `searchOverviewInputSchema` (1 to 400 days).
 */
export function resolveSearchOverviewPeriod(
  period: SearchOverviewPeriod,
  referenceDate: Date = new Date(),
): ResolvedOverviewPeriod {
  const option =
    PERIOD_OPTIONS.find((item) => item.value === period) ?? PERIOD_OPTIONS[2];
  const appliedDays = Math.min(option.requestedDays, MAX_BACKEND_PERIOD_DAYS);
  const clamped =
    period === "all" || option.requestedDays > MAX_BACKEND_PERIOD_DAYS;
  const endUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  );
  const startUtc = endUtc - (appliedDays - 1) * DAY_MS;

  return {
    period,
    startDate: toIsoDateUtc(new Date(startUtc)),
    endDate: toIsoDateUtc(new Date(endUtc)),
    appliedDays,
    clamped,
  };
}

export type GrowthDirection = "gain" | "loss" | "flat" | "unavailable";

export interface GrowthIndicatorRow {
  indicator: SearchOverviewIndicator;
  direction: GrowthDirection;
  relativePercent: number | null;
  magnitude: number;
}

interface GrowthComparison {
  period: SearchOverview["period"];
  all: GrowthIndicatorRow[];
  winners: GrowthIndicatorRow[];
  losers: GrowthIndicatorRow[];
  flat: GrowthIndicatorRow[];
  unavailable: GrowthIndicatorRow[];
}

function classifyDirection(
  indicator: SearchOverviewIndicator,
): GrowthDirection {
  if (
    indicator.value === null ||
    indicator.previous === null ||
    indicator.change === null
  ) {
    return "unavailable";
  }
  if (indicator.change === 0) return "flat";
  if (indicator.unit === "position") {
    return indicator.change < 0 ? "gain" : "loss";
  }
  return indicator.change > 0 ? "gain" : "loss";
}

function computeMagnitude(
  indicator: SearchOverviewIndicator,
  relativePercent: number | null,
): number {
  if (indicator.change === null) return 0;
  if (relativePercent !== null) return Math.abs(relativePercent);
  return Math.abs(indicator.change);
}

function compareByMagnitude(
  a: GrowthIndicatorRow,
  b: GrowthIndicatorRow,
): number {
  return (
    b.magnitude - a.magnitude ||
    a.indicator.label.localeCompare(b.indicator.label, "pt-BR")
  );
}

/**
 * Classifies equivalent-period indicators into winners, losers, flat, and
 * unavailable without fabricating zero baselines.
 */
export function buildGrowthComparison(
  overview: SearchOverview,
): GrowthComparison {
  const all: GrowthIndicatorRow[] = overview.cards.map((indicator) => {
    const direction = classifyDirection(indicator);
    const relativePercent =
      indicator.unit === "count" &&
      indicator.previous !== null &&
      indicator.previous > 0 &&
      indicator.change !== null
        ? Math.round((indicator.change / indicator.previous) * 1000) / 10
        : null;
    return {
      indicator,
      direction,
      relativePercent,
      magnitude: computeMagnitude(indicator, relativePercent),
    };
  });

  return {
    period: overview.period,
    all,
    winners: sort(
      all.filter((row) => row.direction === "gain"),
      compareByMagnitude,
    ),
    losers: sort(
      all.filter((row) => row.direction === "loss"),
      compareByMagnitude,
    ),
    flat: all.filter((row) => row.direction === "flat"),
    unavailable: all.filter((row) => row.direction === "unavailable"),
  };
}
