import { sort } from "remeda";
import {
  CannibalizationHistoryRepository,
  type CannibalizationCaseReviewRow,
  type CannibalizationCaseRow,
  type CannibalizationCaseSnapshotRow,
  type CannibalizationCaseUrlRow,
} from "@/server/features/cannibalization/repositories/CannibalizationHistoryRepository";
import { isInterventionReview } from "@/server/features/cannibalization/services/CannibalizationHistorySync";
import { deriveCaseTrend, normalizeQueryText } from "@/shared/cannibalization";
import type {
  CannibalizationCaseListItem,
  CannibalizationCaseStatus,
  CannibalizationClassification,
  CannibalizationDateRange,
  CannibalizationHistoryOverview,
  CannibalizationMarket,
  CannibalizationPeriodSummaryRow,
} from "@/types/schemas/cannibalization";

const CASE_STATUS_PRIORITY: Record<CannibalizationCaseStatus, number> = {
  reopened: 0,
  open: 1,
  in_progress: 2,
  monitoring: 3,
  resolved: 4,
  ignored: 5,
};

export function toMarketFromCaseRow(
  row: CannibalizationCaseRow,
): CannibalizationMarket {
  return {
    configId: row.configId,
    domain: row.domain,
    locationCode: row.locationCode,
    locationName: row.locationName,
    languageCode: row.languageCode,
    countryCodeAlpha3: row.countryCodeAlpha3,
    devices: "both",
  };
}

function buildPeriodEvolution(
  snapshots: CannibalizationCaseSnapshotRow[],
): CannibalizationPeriodSummaryRow[] {
  const buckets = new Map<
    string,
    {
      dateRange: CannibalizationDateRange;
      windowStart: string;
      windowEnd: string;
      casesCount: number;
      probableConflictCount: number;
      duplicationCount: number;
      legitimateVariantCount: number;
      inconclusiveCount: number;
      confidenceSum: number;
    }
  >();

  for (const snap of snapshots) {
    const key = `${snap.dateRange}::${snap.windowStart}::${snap.windowEnd}`;
    const bucket = buckets.get(key) ?? {
      dateRange: snap.dateRange,
      windowStart: snap.windowStart,
      windowEnd: snap.windowEnd,
      casesCount: 0,
      probableConflictCount: 0,
      duplicationCount: 0,
      legitimateVariantCount: 0,
      inconclusiveCount: 0,
      confidenceSum: 0,
    };
    bucket.casesCount += 1;
    bucket.confidenceSum += snap.confidenceScore;
    if (snap.classification === "probable_conflict") {
      bucket.probableConflictCount += 1;
    } else if (snap.classification === "duplication") {
      bucket.duplicationCount += 1;
    } else if (snap.classification === "legitimate_variant") {
      bucket.legitimateVariantCount += 1;
    } else {
      bucket.inconclusiveCount += 1;
    }
    buckets.set(key, bucket);
  }

  return sort(
    Array.from(buckets.values()),
    (a, b) =>
      b.windowEnd.localeCompare(a.windowEnd) ||
      a.dateRange.localeCompare(b.dateRange),
  ).map((b) => ({
    dateRange: b.dateRange,
    windowStart: b.windowStart,
    windowEnd: b.windowEnd,
    casesCount: b.casesCount,
    probableConflictCount: b.probableConflictCount,
    duplicationCount: b.duplicationCount,
    legitimateVariantCount: b.legitimateVariantCount,
    inconclusiveCount: b.inconclusiveCount,
    avgConfidenceScore:
      b.casesCount > 0 ? Math.round(b.confidenceSum / b.casesCount) : null,
  }));
}

function groupByCaseId<T extends { caseId: string }>(
  rows: T[],
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const list = grouped.get(row.caseId) ?? [];
    list.push(row);
    grouped.set(row.caseId, list);
  }
  return grouped;
}

export async function getHistoryOverview(input: {
  projectId: string;
  configId?: string;
  status?: CannibalizationCaseStatus;
  classification?: CannibalizationClassification;
  queryFilter?: string;
  urlFilter?: string;
  limit: number;
}): Promise<CannibalizationHistoryOverview> {
  const [cases, snapshots, reviews] = await Promise.all([
    CannibalizationHistoryRepository.getCasesByProject(input.projectId),
    CannibalizationHistoryRepository.getSnapshotsByProject(input.projectId),
    CannibalizationHistoryRepository.getReviewsByProject(input.projectId),
  ]);

  const caseUrls = await CannibalizationHistoryRepository.getCaseUrlsByCaseIds(
    cases.map((c) => c.id),
  );
  const urlsByCaseId = groupByCaseId<CannibalizationCaseUrlRow>(caseUrls);
  const snapshotsByCaseId =
    groupByCaseId<CannibalizationCaseSnapshotRow>(snapshots);
  const reviewsByCaseId = groupByCaseId<CannibalizationCaseReviewRow>(reviews);

  const statusCounts: Record<CannibalizationCaseStatus, number> = {
    open: 0,
    in_progress: 0,
    monitoring: 0,
    resolved: 0,
    reopened: 0,
    ignored: 0,
  };
  let totalReopenings = 0;
  for (const c of cases) {
    statusCounts[c.status] += 1;
    totalReopenings += c.reopenedCount;
  }

  const normalizedQuery = input.queryFilter
    ? normalizeQueryText(input.queryFilter)
    : null;
  const normalizedUrl = input.urlFilter
    ? input.urlFilter.trim().toLowerCase()
    : null;

  const filteredCases = cases.filter((c) => {
    if (input.configId && c.configId !== input.configId) return false;
    if (input.status && c.status !== input.status) return false;
    if (
      input.classification &&
      c.latestClassification !== input.classification
    ) {
      return false;
    }
    if (normalizedQuery && !c.normalizedQuery.includes(normalizedQuery)) {
      return false;
    }
    if (normalizedUrl) {
      const urls = urlsByCaseId.get(c.id) ?? [];
      if (
        !urls.some(
          (u) =>
            u.url.toLowerCase().includes(normalizedUrl) ||
            u.normalizedUrl.toLowerCase().includes(normalizedUrl),
        )
      ) {
        return false;
      }
    }
    return true;
  });

  const sortedCases = sort(
    filteredCases,
    (a, b) =>
      CASE_STATUS_PRIORITY[a.status] - CASE_STATUS_PRIORITY[b.status] ||
      b.lastEvaluatedAt.localeCompare(a.lastEvaluatedAt) ||
      a.query.localeCompare(b.query),
  ).slice(0, input.limit);

  const listItems: CannibalizationCaseListItem[] = sortedCases.map((c) => {
    const urls = urlsByCaseId.get(c.id) ?? [];
    const caseSnaps = snapshotsByCaseId.get(c.id) ?? [];
    const caseRevs = reviewsByCaseId.get(c.id) ?? [];
    const latestSnap = caseSnaps[0] ?? null;
    const prevSnap = caseSnaps[1] ?? null;

    return {
      id: c.id,
      query: c.query,
      market: toMarketFromCaseRow(c),
      device: c.device,
      status: c.status,
      latestClassification: c.latestClassification,
      latestSeverity: c.latestSeverity,
      latestConfidenceScore: c.latestConfidenceScore,
      latestIsHypothesis: c.latestIsHypothesis,
      primaryUrl: c.primaryUrl,
      responsible: c.responsible,
      suggestedAction: c.suggestedAction,
      latestHumanDecision: c.latestHumanDecision,
      lastReviewedAt: c.lastReviewedAt,
      resolvedAt: c.resolvedAt,
      lastReopenedAt: c.lastReopenedAt,
      reopenedCount: c.reopenedCount,
      firstDetectedAt: c.firstDetectedAt,
      lastEvaluatedAt: c.lastEvaluatedAt,
      urlCount: urls.length,
      urls: urls.map((u) => u.url),
      snapshotsCount: caseSnaps.length,
      interventionsCount: caseRevs.filter(isInterventionReview).length,
      previousClassification: prevSnap?.classification ?? null,
      trend: deriveCaseTrend({
        status: c.status,
        latest: {
          classification: latestSnap?.classification ?? c.latestClassification,
          secondaryUrlShare: latestSnap?.secondaryUrlShare ?? null,
          switchCount: latestSnap?.rankTrackingSwitchCount ?? 0,
        },
        previous: prevSnap
          ? {
              classification: prevSnap.classification,
              secondaryUrlShare: prevSnap.secondaryUrlShare,
              switchCount: prevSnap.rankTrackingSwitchCount,
            }
          : null,
      }),
    };
  });

  return {
    projectId: input.projectId,
    statusCounts,
    totalCases: cases.length,
    totalInterventions: reviews.filter(isInterventionReview).length,
    totalReopenings,
    periodEvolution: buildPeriodEvolution(snapshots),
    cases: listItems,
  };
}
