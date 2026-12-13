import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import type { CannibalizationRankSnapshotRow } from "@/server/features/cannibalization/repositories/CannibalizationRepository";
import {
  indexGscRows,
  type GscAggregatedUrl,
} from "@/server/features/cannibalization/services/aggregation";
import {
  normalizeQueryText,
  type CannibalizationImpactInterventionOption,
} from "@/shared/cannibalization";
import type { CannibalizationDevice } from "@/types/schemas/cannibalization";

export const IMPACT_GSC_DATA_LAG_DAYS = 3;
export const IMPACT_HORIZONS: readonly (28 | 56)[] = [28, 56];

export type ImpactWindowBounds = {
  horizonDays: 28 | 56;
  beforeStart: string;
  beforeEnd: string;
  afterStart: string;
  afterEnd: string;
  gscAvailableAt: string;
  gscWindowComplete: boolean;
  gscBaselineInRetention: boolean;
  rankWindowComplete: boolean;
};

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addUtcDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return formatUtcDate(d);
}

function sixteenMonthFloorDate(today: Date): string {
  const day = today.getUTCDate();
  const d = new Date(today);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 16);
  const daysInTargetMonth = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, daysInTargetMonth));
  return formatUtcDate(d);
}

export function buildImpactWindowBounds(
  interventionDate: string,
  horizonDays: 28 | 56,
  now: Date,
): ImpactWindowBounds {
  const todayDate = formatUtcDate(now);
  const maxGscDate = addUtcDays(todayDate, -IMPACT_GSC_DATA_LAG_DAYS);
  const minGscDate = sixteenMonthFloorDate(now);

  const beforeStart = addUtcDays(interventionDate, -horizonDays);
  const beforeEnd = addUtcDays(interventionDate, -1);
  const afterStart = addUtcDays(interventionDate, 1);
  const afterEnd = addUtcDays(interventionDate, horizonDays);

  return {
    horizonDays,
    beforeStart,
    beforeEnd,
    afterStart,
    afterEnd,
    gscAvailableAt: addUtcDays(afterEnd, IMPACT_GSC_DATA_LAG_DAYS),
    gscWindowComplete: afterEnd <= maxGscDate,
    gscBaselineInRetention: beforeStart >= minGscDate,
    rankWindowComplete: afterEnd <= todayDate,
  };
}

export function extractGscUrlsForCase(
  rows: GscSearchAnalyticsRow[],
  normalizedQuery: string,
  device: CannibalizationDevice,
): GscAggregatedUrl[] {
  const indexed = indexGscRows(rows);
  if (device === "desktop" || device === "mobile") {
    return indexed.get(`${normalizedQuery}::${device}`)?.urls ?? [];
  }

  const byUrl = new Map<
    string,
    { clicks: number; impressions: number; positionWeightedSum: number }
  >();
  for (const dev of ["desktop", "mobile"] as const) {
    const entry = indexed.get(`${normalizedQuery}::${dev}`);
    if (!entry) continue;
    for (const item of entry.urls) {
      const existing = byUrl.get(item.url);
      if (existing) {
        existing.clicks += item.clicks;
        existing.impressions += item.impressions;
        existing.positionWeightedSum += item.position * item.impressions;
      } else {
        byUrl.set(item.url, {
          clicks: item.clicks,
          impressions: item.impressions,
          positionWeightedSum: item.position * item.impressions,
        });
      }
    }
  }

  return Array.from(byUrl.entries()).map(([url, acc]) => ({
    url,
    clicks: acc.clicks,
    impressions: acc.impressions,
    position:
      acc.impressions > 0 ? acc.positionWeightedSum / acc.impressions : 0,
    ctr: acc.impressions > 0 ? acc.clicks / acc.impressions : 0,
  }));
}

export function filterRankSnapshotsForWindow(
  snapshots: CannibalizationRankSnapshotRow[],
  normalizedQuery: string,
  device: CannibalizationDevice,
  windowStart: string,
  windowEnd: string,
): CannibalizationRankSnapshotRow[] {
  return snapshots.filter((snap) => {
    if (normalizeQueryText(snap.keyword) !== normalizedQuery) return false;
    if (device !== "all" && snap.device !== device) return false;
    const checkedDate = snap.checkedAt.slice(0, 10);
    return checkedDate >= windowStart && checkedDate <= windowEnd;
  });
}

export function selectImpactIntervention(
  interventions: CannibalizationImpactInterventionOption[],
  requestedReviewId?: string,
): CannibalizationImpactInterventionOption | null {
  if (interventions.length === 0) return null;
  if (requestedReviewId) {
    return (
      interventions.find((item) => item.reviewId === requestedReviewId) ?? null
    );
  }
  const technical = interventions.find(
    (item) =>
      item.humanDecision === "apply_intervention" ||
      item.interventionType !== "none",
  );
  return technical ?? interventions[0] ?? null;
}
