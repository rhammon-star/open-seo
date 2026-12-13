import { sort } from "remeda";
import { AppError } from "@/server/lib/errors";
import {
  CannibalizationHistoryRepository,
  type CannibalizationCaseReviewRow,
} from "@/server/features/cannibalization/repositories/CannibalizationHistoryRepository";
import {
  getHistoryOverview,
  toMarketFromCaseRow,
} from "@/server/features/cannibalization/services/CannibalizationHistoryQueries";
import {
  buildLatestRankSignalByKey,
  syncAnalyzedWindow,
} from "@/server/features/cannibalization/services/CannibalizationHistorySync";
import { defaultNextStatusForDecision } from "@/shared/cannibalization";
import type {
  CannibalizationCaseDetail,
  CannibalizationCaseReviewEntry,
  CannibalizationCaseStatus,
  CannibalizationHumanDecision,
  CannibalizationInterventionType,
  CannibalizationPeriodEvolutionPoint,
} from "@/types/schemas/cannibalization";

function toReviewEntry(
  row: CannibalizationCaseReviewRow,
): CannibalizationCaseReviewEntry {
  return {
    id: row.id,
    caseId: row.caseId,
    snapshotId: row.snapshotId,
    reviewerUserId: row.reviewerUserId,
    responsible: row.responsible,
    primaryUrl: row.primaryUrl,
    suggestedAction: row.suggestedAction,
    interventionType: row.interventionType,
    humanDecision: row.humanDecision,
    previousStatus: row.previousStatus,
    nextStatus: row.nextStatus,
    eventSource: row.eventSource,
    notes: row.notes,
    reviewedAt: row.reviewedAt,
  };
}

async function getCaseDetail(input: {
  projectId: string;
  caseId: string;
}): Promise<CannibalizationCaseDetail> {
  const caseRow = await CannibalizationHistoryRepository.getCaseByIdForProject(
    input.projectId,
    input.caseId,
  );
  if (!caseRow) {
    throw new AppError(
      "NOT_FOUND",
      "Caso de canibalização não encontrado para este projeto.",
    );
  }

  const [caseUrls, snapshots, reviews] = await Promise.all([
    CannibalizationHistoryRepository.getCaseUrlsByCaseIds([caseRow.id]),
    CannibalizationHistoryRepository.getSnapshotsByCaseId(
      input.projectId,
      caseRow.id,
    ),
    CannibalizationHistoryRepository.getReviewsByCaseId(
      input.projectId,
      caseRow.id,
    ),
  ]);

  const snapshotUrls =
    await CannibalizationHistoryRepository.getSnapshotUrlsBySnapshotIds(
      snapshots.map((s) => s.id),
    );
  const urlsBySnapshotId = new Map<
    string,
    CannibalizationPeriodEvolutionPoint["urls"]
  >();
  for (const row of snapshotUrls) {
    const list = urlsBySnapshotId.get(row.snapshotId) ?? [];
    list.push({
      url: row.url,
      normalizedUrl: row.normalizedUrl,
      pageRole: row.pageRole,
      gscClicks: row.gscClicks,
      gscImpressions: row.gscImpressions,
      gscPosition: row.gscPosition,
      impressionShare: row.impressionShare,
      rankPosition: row.rankPosition,
      rankAppearances: row.rankAppearances,
      isLatestWinner: row.isLatestWinner,
    });
    urlsBySnapshotId.set(row.snapshotId, list);
  }

  const sortedUrls = sort(
    caseUrls,
    (a, b) =>
      Number(b.isPrimary) - Number(a.isPrimary) ||
      Number(b.isActiveInLatest) - Number(a.isActiveInLatest) ||
      (b.latestGscImpressions ?? -1) - (a.latestGscImpressions ?? -1) ||
      a.url.localeCompare(b.url),
  );

  return {
    id: caseRow.id,
    projectId: caseRow.projectId,
    caseKey: caseRow.caseKey,
    query: caseRow.query,
    market: toMarketFromCaseRow(caseRow),
    device: caseRow.device,
    status: caseRow.status,
    latestClassification: caseRow.latestClassification,
    latestSeverity: caseRow.latestSeverity,
    latestConfidenceScore: caseRow.latestConfidenceScore,
    latestIsHypothesis: caseRow.latestIsHypothesis,
    primaryUrl: caseRow.primaryUrl,
    responsible: caseRow.responsible,
    suggestedAction: caseRow.suggestedAction,
    latestHumanDecision: caseRow.latestHumanDecision,
    lastReviewedAt: caseRow.lastReviewedAt,
    resolvedAt: caseRow.resolvedAt,
    lastReopenedAt: caseRow.lastReopenedAt,
    reopenedCount: caseRow.reopenedCount,
    firstDetectedAt: caseRow.firstDetectedAt,
    lastEvaluatedAt: caseRow.lastEvaluatedAt,
    urls: sortedUrls.map((u) => ({
      url: u.url,
      normalizedUrl: u.normalizedUrl,
      pageRole: u.pageRole,
      isPrimary: u.isPrimary,
      isActiveInLatest: u.isActiveInLatest,
      latestGscClicks: u.latestGscClicks,
      latestGscImpressions: u.latestGscImpressions,
      latestGscPosition: u.latestGscPosition,
      latestImpressionShare: u.latestImpressionShare,
      latestRankPosition: u.latestRankPosition,
      latestRankAppearances: u.latestRankAppearances,
      firstSeenAt: u.firstSeenAt,
      lastSeenAt: u.lastSeenAt,
    })),
    snapshots: snapshots.map((s) => ({
      snapshotId: s.id,
      dateRange: s.dateRange,
      windowStart: s.windowStart,
      windowEnd: s.windowEnd,
      classification: s.classification,
      severity: s.severity,
      confidenceLevel: s.confidenceLevel,
      confidenceScore: s.confidenceScore,
      isHypothesis: s.isHypothesis,
      dataSource: s.dataSource,
      gscTotalClicks: s.gscTotalClicks,
      gscTotalImpressions: s.gscTotalImpressions,
      urlCount: s.urlCount,
      primaryUrlShare: s.primaryUrlShare,
      secondaryUrlShare: s.secondaryUrlShare,
      rankTrackingSwitchCount: s.rankTrackingSwitchCount,
      rankTrackingSnapshotCount: s.rankTrackingSnapshotCount,
      rankTrackingLatestUrl: s.rankTrackingLatestUrl,
      rankTrackingLatestPosition: s.rankTrackingLatestPosition,
      recommendation: s.recommendation,
      evaluatedAt: s.evaluatedAt,
      urls: urlsBySnapshotId.get(s.id) ?? [],
    })),
    reviews: reviews.map(toReviewEntry),
  };
}

async function recordReview(input: {
  projectId: string;
  caseId: string;
  reviewerUserId: string | null;
  responsible: string;
  primaryUrl?: string | null;
  suggestedAction: string;
  interventionType: CannibalizationInterventionType;
  humanDecision: CannibalizationHumanDecision;
  nextStatus?: CannibalizationCaseStatus;
  notes?: string | null;
  reviewedAt?: string;
}): Promise<CannibalizationCaseDetail> {
  const existingCase =
    await CannibalizationHistoryRepository.getCaseByIdForProject(
      input.projectId,
      input.caseId,
    );
  if (!existingCase) {
    throw new AppError(
      "NOT_FOUND",
      "Caso de canibalização não encontrado para este projeto.",
    );
  }

  const snapshots = await CannibalizationHistoryRepository.getSnapshotsByCaseId(
    input.projectId,
    existingCase.id,
  );
  const latestSnapshot = snapshots[0] ?? null;
  const reviewedAt = input.reviewedAt ?? new Date().toISOString();
  const nextStatus =
    input.nextStatus ?? defaultNextStatusForDecision(input.humanDecision);
  const previousStatus = existingCase.status;

  const isBecomingReopened =
    nextStatus === "reopened" && previousStatus !== "reopened";
  const resolvedAt =
    nextStatus === "resolved" ? reviewedAt : existingCase.resolvedAt;
  const lastResolvedWindowEnd =
    nextStatus === "resolved"
      ? (latestSnapshot?.windowEnd ?? reviewedAt.slice(0, 10))
      : existingCase.lastResolvedWindowEnd;
  const lastReopenedAt = isBecomingReopened
    ? reviewedAt
    : existingCase.lastReopenedAt;
  const reopenedCount = isBecomingReopened
    ? existingCase.reopenedCount + 1
    : existingCase.reopenedCount;

  const resolvedPrimaryUrl =
    input.primaryUrl !== undefined ? input.primaryUrl : existingCase.primaryUrl;

  await CannibalizationHistoryRepository.recordHumanReview({
    projectId: input.projectId,
    caseId: existingCase.id,
    caseUpdate: {
      status: nextStatus,
      primaryUrl: resolvedPrimaryUrl,
      responsible: input.responsible,
      suggestedAction: input.suggestedAction,
      latestHumanDecision: input.humanDecision,
      lastReviewedAt: reviewedAt,
      resolvedAt,
      lastResolvedWindowEnd,
      lastReopenedAt,
      reopenedCount,
      updatedAt: reviewedAt,
    },
    reviewRow: {
      id: crypto.randomUUID(),
      projectId: input.projectId,
      caseId: existingCase.id,
      snapshotId: latestSnapshot?.id ?? null,
      reviewerUserId: input.reviewerUserId,
      responsible: input.responsible,
      primaryUrl: resolvedPrimaryUrl,
      suggestedAction: input.suggestedAction,
      interventionType: input.interventionType,
      humanDecision: input.humanDecision,
      previousStatus,
      nextStatus,
      eventSource: "human",
      notes: input.notes ?? null,
      reviewedAt,
    },
  });

  return getCaseDetail({
    projectId: input.projectId,
    caseId: existingCase.id,
  });
}

export const CannibalizationHistoryService = {
  buildLatestRankSignalByKey,
  syncAnalyzedWindow,
  getHistoryOverview,
  getCaseDetail,
  recordReview,
};
