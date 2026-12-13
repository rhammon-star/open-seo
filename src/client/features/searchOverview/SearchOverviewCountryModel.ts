import { sort } from "remeda";
import type { SearchOverview } from "@/types/schemas/searchOverview";
import {
  formatMarketLocation,
  formatRegion,
  weightedAveragePosition,
} from "./CountriesRegion";

export interface CountryComparisonRow {
  code: string;
  name: string;
  flag: string;
  gscKey: string | null;
  locationCode: number | null;
  clicks: number | null;
  impressions: number | null;
  ctr: number | null;
  averagePosition: number | null;
  clickShare: number | null;
  aiAnswers: number | null;
  aiMentions: number | null;
  aiVisibility: number | null;
}

interface CountryComparisonModel {
  allRows: CountryComparisonRow[];
  comparedRows: CountryComparisonRow[];
  usingDefaultSelection: boolean;
  totals: {
    clicks: number | null;
    impressions: number | null;
    averagePosition: number | null;
    aiAnswers: number | null;
    aiMentions: number | null;
    aiVisibility: number | null;
  };
  leaders: {
    aiVisibility: string | null;
    aiMentions: string | null;
    clicks: string | null;
    impressions: string | null;
    averagePosition: string | null;
  };
}

function normalizeShortCode(code: string): string {
  const upper = code.trim().toUpperCase();
  return upper === "UK" ? "GB" : upper;
}

function findLeader(
  rows: ReadonlyArray<CountryComparisonRow>,
  pick: (row: CountryComparisonRow) => number | null,
  mode: "max" | "min",
): string | null {
  const candidates = rows
    .map((row) => ({ code: row.code, value: pick(row) }))
    .filter(
      (entry): entry is { code: string; value: number } => entry.value !== null,
    );
  if (candidates.length < 2) return null;
  const ordered = sort(candidates, (a, b) =>
    mode === "max" ? b.value - a.value : a.value - b.value,
  );
  if (ordered[0].value === ordered[1].value) return null;
  return ordered[0].code;
}

function matchesSelection(
  row: CountryComparisonRow,
  selectedLower: ReadonlySet<string>,
): boolean {
  if (selectedLower.has(row.code.toLowerCase())) return true;
  if (row.gscKey && selectedLower.has(row.gscKey.toLowerCase())) return true;
  if (
    row.locationCode !== null &&
    selectedLower.has(String(row.locationCode))
  ) {
    return true;
  }
  return false;
}

/**
 * Unifies Search Console countries and AI markets by ISO country code so
 * markets can be compared side-by-side without turning missing data into zero.
 */
export function buildCountryComparison(
  overview: SearchOverview,
  selectedKeys: ReadonlySet<string>,
): CountryComparisonModel {
  const byCode = new Map<string, CountryComparisonRow>();
  const totalClicks = overview.countries.reduce((sum, c) => sum + c.clicks, 0);

  for (const country of overview.countries) {
    const region = formatRegion(country.country);
    const code = normalizeShortCode(region.code);
    byCode.set(code, {
      code,
      name: region.name,
      flag: region.flag,
      gscKey: country.country,
      locationCode: null,
      clicks: country.clicks,
      impressions: country.impressions,
      ctr: country.ctr,
      averagePosition: country.averagePosition,
      clickShare:
        totalClicks > 0
          ? Math.round((country.clicks / totalClicks) * 1000) / 10
          : null,
      aiAnswers: null,
      aiMentions: null,
      aiVisibility: null,
    });
  }

  for (const market of overview.aiMarkets) {
    const region = formatMarketLocation(market.locationCode);
    const code = normalizeShortCode(region.code);
    const existing = byCode.get(code);
    if (existing) {
      const answers = (existing.aiAnswers ?? 0) + market.answers;
      const mentions = (existing.aiMentions ?? 0) + market.mentions;
      existing.locationCode = existing.locationCode ?? market.locationCode;
      existing.aiAnswers = answers;
      existing.aiMentions = mentions;
      existing.aiVisibility =
        answers > 0 ? Math.round((mentions / answers) * 1000) / 10 : null;
    } else {
      byCode.set(code, {
        code,
        name: region.name,
        flag: region.flag,
        gscKey: null,
        locationCode: market.locationCode,
        clicks: null,
        impressions: null,
        ctr: null,
        averagePosition: null,
        clickShare: null,
        aiAnswers: market.answers,
        aiMentions: market.mentions,
        aiVisibility: market.visibility,
      });
    }
  }

  const allRows = sort(
    [...byCode.values()],
    (a, b) =>
      (b.aiMentions ?? 0) +
        (b.clicks ?? 0) -
        ((a.aiMentions ?? 0) + (a.clicks ?? 0)) || a.code.localeCompare(b.code),
  );

  const selectedLower = new Set(
    [...selectedKeys].map((token) => token.trim().toLowerCase()),
  );
  const filtered =
    selectedLower.size > 0
      ? allRows.filter((row) => matchesSelection(row, selectedLower))
      : [];
  const usingDefaultSelection = filtered.length === 0;
  const comparedRows = usingDefaultSelection ? allRows.slice(0, 4) : filtered;

  const hasGsc = overview.countries.length > 0;
  const hasAi = overview.aiMarkets.length > 0;
  const totalAiAnswers = overview.aiMarkets.reduce(
    (sum, m) => sum + m.answers,
    0,
  );
  const totalAiMentions = overview.aiMarkets.reduce(
    (sum, m) => sum + m.mentions,
    0,
  );

  return {
    allRows,
    comparedRows,
    usingDefaultSelection,
    totals: {
      clicks: hasGsc ? totalClicks : null,
      impressions: hasGsc
        ? overview.countries.reduce((sum, c) => sum + c.impressions, 0)
        : null,
      averagePosition: hasGsc
        ? weightedAveragePosition(overview.countries)
        : null,
      aiAnswers: hasAi ? totalAiAnswers : null,
      aiMentions: hasAi ? totalAiMentions : null,
      aiVisibility:
        hasAi && totalAiAnswers > 0
          ? Math.round((totalAiMentions / totalAiAnswers) * 1000) / 10
          : null,
    },
    leaders: {
      aiVisibility: findLeader(comparedRows, (r) => r.aiVisibility, "max"),
      aiMentions: findLeader(comparedRows, (r) => r.aiMentions, "max"),
      clicks: findLeader(comparedRows, (r) => r.clicks, "max"),
      impressions: findLeader(comparedRows, (r) => r.impressions, "max"),
      averagePosition: findLeader(
        comparedRows,
        (r) => r.averagePosition,
        "min",
      ),
    },
  };
}
