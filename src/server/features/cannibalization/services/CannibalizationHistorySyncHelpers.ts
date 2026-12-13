import { sort } from "remeda";
import type {
  CannibalizationCaseReviewRow,
  CannibalizationCaseRow,
  CannibalizationCaseSnapshotRow,
  NewCannibalizationCaseUrlRow,
  NewCannibalizationSnapshotUrlRow,
} from "@/server/features/cannibalization/repositories/CannibalizationHistoryRepository";
import { deriveCaseTrend } from "@/shared/cannibalization";
import type {
  CannibalizationCaseStatus,
  CannibalizationCaseSummary,
  CannibalizationQueryDiagnostic,
} from "@/types/schemas/cannibalization";

export function isInterventionReview(
  review: CannibalizationCaseReviewRow,
): boolean {
  return (
    review.eventSource === "human" &&
    (review.interventionType !== "none" ||
      review.humanDecision === "apply_intervention" ||
      review.humanDecision === "mark_resolved")
  );
}

function buildPreviousSnapshotLookup(
  snapshots: CannibalizationCaseSnapshotRow[],
  currentSnapshotId: string,
): CannibalizationCaseSnapshotRow | null {
  const ordered = sort(
    snapshots.filter((s) => s.id !== currentSnapshotId),
    (a, b) =>
      b.windowEnd.localeCompare(a.windowEnd) ||
      b.evaluatedAt.localeCompare(a.evaluatedAt),
  );
  return ordered[0] ?? null;
}

export function buildCaseUrlRows(input: {
  caseId: string;
  snapshotId: string;
  nowIso: string;
  primaryUrl: string | null;
  diag: CannibalizationQueryDiagnostic;
}): {
  caseUrlUpserts: NewCannibalizationCaseUrlRow[];
  snapshotUrlInserts: NewCannibalizationSnapshotUrlRow[];
} {
  const caseUrlUpserts: NewCannibalizationCaseUrlRow[] = input.diag.urls.map(
    (u) => ({
      id: crypto.randomUUID(),
      caseId: input.caseId,
      url: u.url,
      normalizedUrl: u.normalizedUrl,
      pageRole: u.pageRole,
      isPrimary: input.primaryUrl === u.url,
      isActiveInLatest: true,
      latestGscClicks: u.gsc?.clicks ?? null,
      latestGscImpressions: u.gsc?.impressions ?? null,
      latestGscPosition: u.gsc?.position ?? null,
      latestImpressionShare: u.gsc?.impressionShare ?? null,
      latestRankPosition: u.rankTracking?.currentPosition ?? null,
      latestRankAppearances: u.rankTracking?.appearances ?? null,
      firstSeenAt: input.nowIso,
      lastSeenAt: input.nowIso,
    }),
  );

  const snapshotUrlInserts: NewCannibalizationSnapshotUrlRow[] =
    input.diag.urls.map((u) => ({
      id: crypto.randomUUID(),
      snapshotId: input.snapshotId,
      url: u.url,
      normalizedUrl: u.normalizedUrl,
      pageRole: u.pageRole,
      gscClicks: u.gsc?.clicks ?? null,
      gscImpressions: u.gsc?.impressions ?? null,
      gscPosition: u.gsc?.position ?? null,
      impressionShare: u.gsc?.impressionShare ?? null,
      rankPosition: u.rankTracking?.currentPosition ?? null,
      rankAppearances: u.rankTracking?.appearances ?? null,
      isLatestWinner: u.rankTracking?.isLatestWinner ?? false,
    }));

  return { caseUrlUpserts, snapshotUrlInserts };
}

export function buildCaseSummaryFromSync(input: {
  caseId: string;
  snapshotId: string;
  status: CannibalizationCaseStatus;
  lastReopenedAt: string | null;
  reopenedCount: number;
  suggestedAction: string;
  diag: CannibalizationQueryDiagnostic;
  existingCase: CannibalizationCaseRow | undefined;
  existingSnapshot: CannibalizationCaseSnapshotRow | undefined;
  caseSnapshots: CannibalizationCaseSnapshotRow[];
  caseReviews: CannibalizationCaseReviewRow[];
}): CannibalizationCaseSummary {
  const previousSnapshot = buildPreviousSnapshotLookup(
    input.caseSnapshots,
    input.snapshotId,
  );
  return {
    caseId: input.caseId,
    status: input.status,
    primaryUrl: input.existingCase?.primaryUrl ?? null,
    responsible: input.existingCase?.responsible ?? null,
    suggestedAction: input.suggestedAction,
    lastHumanDecision: input.existingCase?.latestHumanDecision ?? null,
    lastReviewedAt: input.existingCase?.lastReviewedAt ?? null,
    resolvedAt: input.existingCase?.resolvedAt ?? null,
    lastReopenedAt: input.lastReopenedAt,
    reopenedCount: input.reopenedCount,
    interventionsCount: input.caseReviews.filter(isInterventionReview).length,
    snapshotsCount: input.existingSnapshot
      ? input.caseSnapshots.length
      : input.caseSnapshots.length + 1,
    previousClassification: previousSnapshot?.classification ?? null,
    previousSecondaryUrlShare: previousSnapshot?.secondaryUrlShare ?? null,
    previousSwitchCount: previousSnapshot?.rankTrackingSwitchCount ?? null,
    trend: deriveCaseTrend({
      status: input.status,
      latest: {
        classification: input.diag.classification,
        secondaryUrlShare: input.diag.metrics.secondaryUrlShare,
        switchCount: input.diag.metrics.rankTrackingSwitchCount,
      },
      previous: previousSnapshot
        ? {
            classification: previousSnapshot.classification,
            secondaryUrlShare: previousSnapshot.secondaryUrlShare,
            switchCount: previousSnapshot.rankTrackingSwitchCount,
          }
        : null,
    }),
  };
}
