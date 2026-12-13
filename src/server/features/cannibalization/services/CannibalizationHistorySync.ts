import type { CannibalizationRankSnapshotRow } from "@/server/features/cannibalization/repositories/CannibalizationRepository";
import {
  CannibalizationHistoryRepository,
  type CannibalizationCaseReviewRow,
  type CannibalizationCaseRow,
  type CannibalizationCaseSnapshotRow,
  type NewCannibalizationCaseReviewRow,
  type NewCannibalizationCaseRow,
  type NewCannibalizationCaseSnapshotRow,
  type NewCannibalizationCaseUrlRow,
  type NewCannibalizationSnapshotUrlRow,
} from "@/server/features/cannibalization/repositories/CannibalizationHistoryRepository";
import {
  buildCaseSummaryFromSync,
  buildCaseUrlRows,
  isInterventionReview,
} from "@/server/features/cannibalization/services/CannibalizationHistorySyncHelpers";
import {
  CLASSIFICATION_LABELS,
  buildCannibalizationCaseKey,
  normalizeQueryText,
} from "@/shared/cannibalization";
export { isInterventionReview };
import type {
  CannibalizationCaseStatus,
  CannibalizationCaseSummary,
  CannibalizationClassification,
  CannibalizationDateRange,
  CannibalizationGscStatus,
  CannibalizationQueryDiagnostic,
} from "@/types/schemas/cannibalization";

function resolveWindowBounds(
  gscStatus: CannibalizationGscStatus,
  lookbackDays: number,
  now: Date,
): { windowStart: string; windowEnd: string } {
  if (gscStatus.range) {
    return {
      windowStart: gscStatus.range.startDate,
      windowEnd: gscStatus.range.endDate,
    };
  }
  const windowEnd = now.toISOString().slice(0, 10);
  const windowStart = new Date(now.getTime() - lookbackDays * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return { windowStart, windowEnd };
}

function initialStatusForClassification(
  classification: CannibalizationClassification,
): CannibalizationCaseStatus {
  return classification === "probable_conflict" ||
    classification === "duplication"
    ? "open"
    : "monitoring";
}

function shouldPersistDiagnostic(
  diag: CannibalizationQueryDiagnostic,
  existingCase: CannibalizationCaseRow | undefined,
): boolean {
  if (existingCase) return true;
  return (
    diag.classification === "probable_conflict" ||
    diag.classification === "duplication" ||
    diag.classification === "legitimate_variant" ||
    diag.urls.length >= 2
  );
}

export function buildLatestRankSignalByKey(
  rankSnapshots: CannibalizationRankSnapshotRow[],
): Map<string, string> {
  const latestByKey = new Map<string, string>();
  for (const snap of rankSnapshots) {
    const key = `${snap.configId}::${snap.device}::${normalizeQueryText(snap.keyword)}`;
    const prev = latestByKey.get(key);
    if (!prev || snap.checkedAt > prev) {
      latestByKey.set(key, snap.checkedAt);
    }
  }
  return latestByKey;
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

function resolveReopenState(input: {
  projectId: string;
  caseId: string;
  snapshotId: string;
  windowStart: string;
  windowEnd: string;
  nowIso: string;
  latestRankSignalAt: string | null;
  diag: CannibalizationQueryDiagnostic;
  existingCase: CannibalizationCaseRow | undefined;
  caseReviews: CannibalizationCaseReviewRow[];
}): {
  status: CannibalizationCaseStatus;
  reopenedCount: number;
  lastReopenedAt: string | null;
  reopenReview: NewCannibalizationCaseReviewRow | null;
} {
  const existingCase = input.existingCase;
  if (!existingCase) {
    return {
      status: initialStatusForClassification(input.diag.classification),
      reopenedCount: 0,
      lastReopenedAt: null,
      reopenReview: null,
    };
  }

  const isConflictAgain =
    input.diag.classification === "probable_conflict" ||
    input.diag.classification === "duplication";
  const hasNewerWindow =
    existingCase.lastResolvedWindowEnd !== null &&
    input.windowEnd > existingCase.lastResolvedWindowEnd;
  const hasNewerRankSignal =
    input.latestRankSignalAt !== null &&
    existingCase.resolvedAt !== null &&
    input.latestRankSignalAt > existingCase.resolvedAt;

  if (
    existingCase.status !== "resolved" ||
    !isConflictAgain ||
    (!hasNewerWindow && !hasNewerRankSignal)
  ) {
    return {
      status: existingCase.status,
      reopenedCount: existingCase.reopenedCount,
      lastReopenedAt: existingCase.lastReopenedAt,
      reopenReview: null,
    };
  }

  const alreadyReopened = input.caseReviews.some(
    (r) =>
      r.snapshotId === input.snapshotId && r.eventSource === "system_reopen",
  );
  if (alreadyReopened) {
    return {
      status: "reopened",
      reopenedCount: existingCase.reopenedCount,
      lastReopenedAt: existingCase.lastReopenedAt,
      reopenReview: null,
    };
  }

  return {
    status: "reopened",
    reopenedCount: existingCase.reopenedCount + 1,
    lastReopenedAt: input.nowIso,
    reopenReview: {
      id: crypto.randomUUID(),
      projectId: input.projectId,
      caseId: input.caseId,
      snapshotId: input.snapshotId,
      reviewerUserId: null,
      responsible: existingCase.responsible ?? "Sistema (reprocessamento)",
      primaryUrl: existingCase.primaryUrl,
      suggestedAction: input.diag.recommendation,
      interventionType: "none",
      humanDecision: "reopen",
      previousStatus: "resolved",
      nextStatus: "reopened",
      eventSource: "system_reopen",
      notes: `Conflito (${CLASSIFICATION_LABELS[input.diag.classification]}) voltou a aparecer na janela ${input.windowStart} a ${input.windowEnd} após resolução.`,
      reviewedAt: input.nowIso,
    },
  };
}

function buildDiagnosticSyncPayload(input: {
  projectId: string;
  caseKey: string;
  dateRange: CannibalizationDateRange;
  windowStart: string;
  windowEnd: string;
  nowIso: string;
  diag: CannibalizationQueryDiagnostic;
  existingCase: CannibalizationCaseRow | undefined;
  existingSnapshot: CannibalizationCaseSnapshotRow | undefined;
  caseSnapshots: CannibalizationCaseSnapshotRow[];
  caseReviews: CannibalizationCaseReviewRow[];
  latestRankSignalAt: string | null;
}) {
  const { diag, existingCase, existingSnapshot } = input;
  const caseId = existingCase?.id ?? crypto.randomUUID();
  const snapshotId = existingSnapshot?.id ?? crypto.randomUUID();

  const reopenState = resolveReopenState({
    projectId: input.projectId,
    caseId,
    snapshotId,
    windowStart: input.windowStart,
    windowEnd: input.windowEnd,
    nowIso: input.nowIso,
    latestRankSignalAt: input.latestRankSignalAt,
    diag,
    existingCase,
    caseReviews: input.caseReviews,
  });

  const suggestedAction =
    existingCase?.latestHumanDecision && existingCase.suggestedAction
      ? existingCase.suggestedAction
      : diag.recommendation;

  const caseUpsert: NewCannibalizationCaseRow = {
    id: caseId,
    projectId: input.projectId,
    caseKey: input.caseKey,
    configId: diag.market.configId,
    query: diag.query,
    normalizedQuery: normalizeQueryText(diag.query),
    domain: diag.market.domain,
    locationCode: diag.market.locationCode,
    locationName: diag.market.locationName,
    languageCode: diag.market.languageCode,
    countryCodeAlpha3: diag.market.countryCodeAlpha3,
    device: diag.device,
    status: reopenState.status,
    latestClassification: diag.classification,
    latestSeverity: diag.severity,
    latestConfidenceScore: diag.confidence.score,
    latestIsHypothesis: diag.isHypothesis,
    primaryUrl: existingCase?.primaryUrl ?? null,
    responsible: existingCase?.responsible ?? null,
    suggestedAction,
    latestHumanDecision: existingCase?.latestHumanDecision ?? null,
    lastReviewedAt: existingCase?.lastReviewedAt ?? null,
    resolvedAt: existingCase?.resolvedAt ?? null,
    lastResolvedWindowEnd: existingCase?.lastResolvedWindowEnd ?? null,
    lastReopenedAt: reopenState.lastReopenedAt,
    reopenedCount: reopenState.reopenedCount,
    firstDetectedAt: existingCase?.firstDetectedAt ?? input.nowIso,
    lastEvaluatedAt: input.nowIso,
    createdAt: existingCase?.createdAt ?? input.nowIso,
    updatedAt: input.nowIso,
  };

  const snapshotUpsert: NewCannibalizationCaseSnapshotRow = {
    id: snapshotId,
    projectId: input.projectId,
    caseId,
    dateRange: input.dateRange,
    windowStart: input.windowStart,
    windowEnd: input.windowEnd,
    classification: diag.classification,
    severity: diag.severity,
    confidenceLevel: diag.confidence.level,
    confidenceScore: diag.confidence.score,
    isHypothesis: diag.isHypothesis,
    dataSource: diag.dataSource,
    gscTotalClicks: diag.metrics.gscTotalClicks,
    gscTotalImpressions: diag.metrics.gscTotalImpressions,
    urlCount: diag.metrics.urlCount,
    primaryUrlShare: diag.metrics.primaryUrlShare,
    secondaryUrlShare: diag.metrics.secondaryUrlShare,
    rankTrackingSwitchCount: diag.metrics.rankTrackingSwitchCount,
    rankTrackingSnapshotCount: diag.metrics.rankTrackingSnapshotCount,
    rankTrackingLatestUrl: diag.metrics.rankTrackingLatestUrl,
    rankTrackingLatestPosition: diag.metrics.rankTrackingLatestPosition,
    latestRankSignalAt: input.latestRankSignalAt,
    recommendation: diag.recommendation,
    evaluatedAt: input.nowIso,
    createdAt: existingSnapshot?.createdAt ?? input.nowIso,
  };

  const { caseUrlUpserts, snapshotUrlInserts } = buildCaseUrlRows({
    caseId,
    snapshotId,
    nowIso: input.nowIso,
    primaryUrl: existingCase?.primaryUrl ?? null,
    diag,
  });

  const summary = buildCaseSummaryFromSync({
    caseId,
    snapshotId,
    status: reopenState.status,
    lastReopenedAt: reopenState.lastReopenedAt,
    reopenedCount: reopenState.reopenedCount,
    suggestedAction,
    diag,
    existingCase,
    existingSnapshot,
    caseSnapshots: input.caseSnapshots,
    caseReviews: input.caseReviews,
  });

  return {
    caseId,
    snapshotId,
    caseUpsert,
    snapshotUpsert,
    caseUrlUpserts,
    snapshotUrlInserts,
    reopenReview: reopenState.reopenReview,
    summary,
  };
}

export async function syncAnalyzedWindow(input: {
  projectId: string;
  dateRange: CannibalizationDateRange;
  lookbackDays: number;
  gscStatus: CannibalizationGscStatus;
  diagnostics: CannibalizationQueryDiagnostic[];
  latestRankSignalByKey: Map<string, string>;
  now?: Date;
}): Promise<Map<string, CannibalizationCaseSummary>> {
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const { windowStart, windowEnd } = resolveWindowBounds(
    input.gscStatus,
    input.lookbackDays,
    now,
  );

  const [existingCases, existingSnapshots, existingReviews] = await Promise.all(
    [
      CannibalizationHistoryRepository.getCasesByProject(input.projectId),
      CannibalizationHistoryRepository.getSnapshotsByProject(input.projectId),
      CannibalizationHistoryRepository.getReviewsByProject(input.projectId),
    ],
  );

  const existingCaseByKey = new Map(existingCases.map((c) => [c.caseKey, c]));
  const snapshotsByCaseId = groupByCaseId(existingSnapshots);
  const reviewsByCaseId = groupByCaseId(existingReviews);
  const snapshotByWindowKey = new Map(
    existingSnapshots.map((s) => [
      `${s.caseId}::${s.dateRange}::${s.windowStart}::${s.windowEnd}`,
      s,
    ]),
  );

  const caseUpserts: NewCannibalizationCaseRow[] = [];
  const deactivatedCaseIds: string[] = [];
  const caseUrlUpserts: NewCannibalizationCaseUrlRow[] = [];
  const snapshotUpserts: NewCannibalizationCaseSnapshotRow[] = [];
  const snapshotIdsToClearUrls: string[] = [];
  const snapshotUrlInserts: NewCannibalizationSnapshotUrlRow[] = [];
  const systemReopenReviews: NewCannibalizationCaseReviewRow[] = [];
  const summariesByCaseKey = new Map<string, CannibalizationCaseSummary>();
  const processedKeys = new Set<string>();

  for (const diag of input.diagnostics) {
    const caseKey = buildCannibalizationCaseKey({
      configId: diag.market.configId,
      locationCode: diag.market.locationCode,
      languageCode: diag.market.languageCode,
      device: diag.device,
      query: diag.query,
    });
    if (processedKeys.has(caseKey)) continue;

    const existingCase = existingCaseByKey.get(caseKey);
    if (!shouldPersistDiagnostic(diag, existingCase)) continue;
    processedKeys.add(caseKey);

    const caseId = existingCase?.id ?? crypto.randomUUID();
    const existingSnapshot = snapshotByWindowKey.get(
      `${caseId}::${input.dateRange}::${windowStart}::${windowEnd}`,
    );
    const built = buildDiagnosticSyncPayload({
      projectId: input.projectId,
      caseKey,
      dateRange: input.dateRange,
      windowStart,
      windowEnd,
      nowIso,
      diag,
      existingCase,
      existingSnapshot,
      caseSnapshots: snapshotsByCaseId.get(caseId) ?? [],
      caseReviews: reviewsByCaseId.get(caseId) ?? [],
      latestRankSignalAt: input.latestRankSignalByKey.get(caseKey) ?? null,
    });

    caseUpserts.push(built.caseUpsert);
    if (existingCase) deactivatedCaseIds.push(built.caseId);
    if (existingSnapshot) snapshotIdsToClearUrls.push(built.snapshotId);
    snapshotUpserts.push(built.snapshotUpsert);
    caseUrlUpserts.push(...built.caseUrlUpserts);
    snapshotUrlInserts.push(...built.snapshotUrlInserts);
    if (built.reopenReview) systemReopenReviews.push(built.reopenReview);
    summariesByCaseKey.set(caseKey, built.summary);
  }

  if (caseUpserts.length > 0) {
    await CannibalizationHistoryRepository.persistSyncedWindow({
      caseUpserts,
      deactivatedCaseIds,
      caseUrlUpserts,
      snapshotUpserts,
      snapshotIdsToClearUrls,
      snapshotUrlInserts,
      systemReopenReviews,
    });
  }

  return summariesByCaseKey;
}
