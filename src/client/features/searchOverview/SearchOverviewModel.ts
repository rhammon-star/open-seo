import { sort } from "remeda";
import { LOCATION_OPTIONS } from "@/shared/keyword-locations";
import type {
  SearchOverviewPeriod,
  SearchOverviewSourceMode,
} from "@/types/schemas/dashboard";
import type {
  SearchOverview,
  SearchOverviewIndicator,
} from "@/types/schemas/searchOverview";
import { formatMarketLocation, formatRegion } from "./CountriesRegion";

export {
  buildCountryComparison,
  type CountryComparisonRow,
} from "./SearchOverviewCountryModel";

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

export function parseCountryParam(raw?: string): Set<string> {
  if (!raw) return new Set();
  const next = new Set<string>();
  for (const token of raw.split(",")) {
    const clean = token.trim();
    if (clean) next.add(clean);
  }
  return next;
}

export function serializeCountryParam(
  selected: ReadonlySet<string>,
): string | undefined {
  if (selected.size === 0) return undefined;
  return sort([...selected], (a, b) => a.localeCompare(b)).join(",");
}

function normalizeShortCode(code: string): string {
  const upper = code.trim().toUpperCase();
  return upper === "UK" ? "GB" : upper;
}

const LOCATION_BY_SHORT_CODE = new Map(
  LOCATION_OPTIONS.map((option) => [
    normalizeShortCode(option.shortLabel),
    option.code,
  ]),
);

/**
 * Maps a single selected country or market key to a numeric DataForSEO
 * `locationCode` when possible. Multiple selections leave the query unfiltered.
 */
export function resolveLocationCodeFilter(
  selected: ReadonlySet<string>,
): number | undefined {
  if (selected.size !== 1) return undefined;
  const [only] = selected;
  if (!only) return undefined;
  if (/^\d+$/.test(only)) {
    const parsed = Number(only);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
  }
  const region = formatRegion(only);
  return LOCATION_BY_SHORT_CODE.get(normalizeShortCode(region.code));
}

export function buildCountryFilterOptions(
  overview: SearchOverview | undefined,
  source: SearchOverviewSourceMode,
  selected: ReadonlySet<string>,
): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [
    { value: "all", label: "Todos os países" },
  ];
  const seen = new Set<string>(["all"]);

  if (overview) {
    if (source === "ai") {
      for (const market of overview.aiMarkets) {
        const key = String(market.locationCode);
        if (seen.has(key)) continue;
        seen.add(key);
        const region = formatMarketLocation(market.locationCode);
        options.push({
          value: key,
          label: `${region.flag ? `${region.flag} ` : ""}${region.code} · ${region.name}`,
        });
      }
    } else {
      for (const country of overview.countries) {
        if (seen.has(country.country)) continue;
        seen.add(country.country);
        const region = formatRegion(country.country);
        options.push({
          value: country.country,
          label: `${region.flag ? `${region.flag} ` : ""}${region.code} · ${region.name}`,
        });
      }
    }
  }

  // Keep single selected URL filter visible even when the filtered response omits peers.
  if (selected.size === 1) {
    const [only] = selected;
    if (only && !seen.has(only)) {
      const region = /^\d+$/.test(only)
        ? formatMarketLocation(Number(only))
        : formatRegion(only);
      options.push({
        value: only,
        label: `${region.flag ? `${region.flag} ` : ""}${region.code} · ${region.name}`,
      });
    }
  }

  return options;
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
