import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { DB_BATCH_SIZE, executeInBatches, runBatch } from "@/db/runBatch";
import {
  cannibalizationCaseReviews,
  cannibalizationCaseSnapshots,
  cannibalizationCaseUrls,
  cannibalizationCases,
  cannibalizationSnapshotUrls,
} from "@/db/schema";

export type CannibalizationCaseRow = typeof cannibalizationCases.$inferSelect;
export type NewCannibalizationCaseRow =
  typeof cannibalizationCases.$inferInsert;
export type CannibalizationCaseUrlRow =
  typeof cannibalizationCaseUrls.$inferSelect;
export type NewCannibalizationCaseUrlRow =
  typeof cannibalizationCaseUrls.$inferInsert;
export type CannibalizationCaseSnapshotRow =
  typeof cannibalizationCaseSnapshots.$inferSelect;
export type NewCannibalizationCaseSnapshotRow =
  typeof cannibalizationCaseSnapshots.$inferInsert;
export type CannibalizationSnapshotUrlRow =
  typeof cannibalizationSnapshotUrls.$inferSelect;
export type NewCannibalizationSnapshotUrlRow =
  typeof cannibalizationSnapshotUrls.$inferInsert;
export type CannibalizationCaseReviewRow =
  typeof cannibalizationCaseReviews.$inferSelect;
export type NewCannibalizationCaseReviewRow =
  typeof cannibalizationCaseReviews.$inferInsert;

async function getCasesByProject(
  projectId: string,
): Promise<CannibalizationCaseRow[]> {
  return db
    .select()
    .from(cannibalizationCases)
    .where(eq(cannibalizationCases.projectId, projectId))
    .orderBy(desc(cannibalizationCases.lastEvaluatedAt));
}

async function getCaseByIdForProject(
  projectId: string,
  caseId: string,
): Promise<CannibalizationCaseRow | null> {
  const rows = await db
    .select()
    .from(cannibalizationCases)
    .where(
      and(
        eq(cannibalizationCases.projectId, projectId),
        eq(cannibalizationCases.id, caseId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function getCaseUrlsByCaseIds(
  caseIds: string[],
): Promise<CannibalizationCaseUrlRow[]> {
  if (caseIds.length === 0) return [];
  const rows: CannibalizationCaseUrlRow[] = [];
  for (let i = 0; i < caseIds.length; i += DB_BATCH_SIZE) {
    const chunk = caseIds.slice(i, i + DB_BATCH_SIZE);
    const batch = await db
      .select()
      .from(cannibalizationCaseUrls)
      .where(inArray(cannibalizationCaseUrls.caseId, chunk));
    rows.push(...batch);
  }
  return rows;
}

async function getSnapshotsByProject(
  projectId: string,
): Promise<CannibalizationCaseSnapshotRow[]> {
  return db
    .select()
    .from(cannibalizationCaseSnapshots)
    .where(eq(cannibalizationCaseSnapshots.projectId, projectId))
    .orderBy(
      desc(cannibalizationCaseSnapshots.windowEnd),
      desc(cannibalizationCaseSnapshots.evaluatedAt),
    );
}

async function getSnapshotsByCaseId(
  projectId: string,
  caseId: string,
): Promise<CannibalizationCaseSnapshotRow[]> {
  return db
    .select()
    .from(cannibalizationCaseSnapshots)
    .where(
      and(
        eq(cannibalizationCaseSnapshots.projectId, projectId),
        eq(cannibalizationCaseSnapshots.caseId, caseId),
      ),
    )
    .orderBy(
      desc(cannibalizationCaseSnapshots.windowEnd),
      desc(cannibalizationCaseSnapshots.evaluatedAt),
    );
}

async function getSnapshotUrlsBySnapshotIds(
  snapshotIds: string[],
): Promise<CannibalizationSnapshotUrlRow[]> {
  if (snapshotIds.length === 0) return [];
  const rows: CannibalizationSnapshotUrlRow[] = [];
  for (let i = 0; i < snapshotIds.length; i += DB_BATCH_SIZE) {
    const chunk = snapshotIds.slice(i, i + DB_BATCH_SIZE);
    const batch = await db
      .select()
      .from(cannibalizationSnapshotUrls)
      .where(inArray(cannibalizationSnapshotUrls.snapshotId, chunk));
    rows.push(...batch);
  }
  return rows;
}

async function getReviewsByProject(
  projectId: string,
): Promise<CannibalizationCaseReviewRow[]> {
  return db
    .select()
    .from(cannibalizationCaseReviews)
    .where(eq(cannibalizationCaseReviews.projectId, projectId))
    .orderBy(desc(cannibalizationCaseReviews.reviewedAt));
}

async function getReviewsByCaseId(
  projectId: string,
  caseId: string,
): Promise<CannibalizationCaseReviewRow[]> {
  return db
    .select()
    .from(cannibalizationCaseReviews)
    .where(
      and(
        eq(cannibalizationCaseReviews.projectId, projectId),
        eq(cannibalizationCaseReviews.caseId, caseId),
      ),
    )
    .orderBy(desc(cannibalizationCaseReviews.reviewedAt));
}

export type PersistSyncedWindowInput = {
  caseUpserts: NewCannibalizationCaseRow[];
  deactivatedCaseIds: string[];
  caseUrlUpserts: NewCannibalizationCaseUrlRow[];
  snapshotUpserts: NewCannibalizationCaseSnapshotRow[];
  snapshotIdsToClearUrls: string[];
  snapshotUrlInserts: NewCannibalizationSnapshotUrlRow[];
  systemReopenReviews: NewCannibalizationCaseReviewRow[];
};

async function persistSyncedWindow(
  input: PersistSyncedWindowInput,
): Promise<void> {
  await executeInBatches(input.caseUpserts, (tx, row) =>
    tx
      .insert(cannibalizationCases)
      .values(row)
      .onConflictDoUpdate({
        target: [cannibalizationCases.projectId, cannibalizationCases.caseKey],
        set: {
          configId: row.configId,
          query: row.query,
          domain: row.domain,
          locationName: row.locationName,
          countryCodeAlpha3: row.countryCodeAlpha3,
          status: row.status,
          latestClassification: row.latestClassification,
          latestSeverity: row.latestSeverity,
          latestConfidenceScore: row.latestConfidenceScore,
          latestIsHypothesis: row.latestIsHypothesis,
          primaryUrl: row.primaryUrl,
          responsible: row.responsible,
          suggestedAction: row.suggestedAction,
          lastReopenedAt: row.lastReopenedAt,
          reopenedCount: row.reopenedCount,
          lastEvaluatedAt: row.lastEvaluatedAt,
          updatedAt: row.updatedAt,
        },
      }),
  );

  await executeInBatches(input.deactivatedCaseIds, (tx, caseId) =>
    tx
      .update(cannibalizationCaseUrls)
      .set({ isActiveInLatest: false })
      .where(eq(cannibalizationCaseUrls.caseId, caseId)),
  );

  await executeInBatches(input.caseUrlUpserts, (tx, row) =>
    tx
      .insert(cannibalizationCaseUrls)
      .values(row)
      .onConflictDoUpdate({
        target: [cannibalizationCaseUrls.caseId, cannibalizationCaseUrls.url],
        set: {
          normalizedUrl: row.normalizedUrl,
          pageRole: row.pageRole,
          isActiveInLatest: row.isActiveInLatest,
          latestGscClicks: row.latestGscClicks,
          latestGscImpressions: row.latestGscImpressions,
          latestGscPosition: row.latestGscPosition,
          latestImpressionShare: row.latestImpressionShare,
          latestRankPosition: row.latestRankPosition,
          latestRankAppearances: row.latestRankAppearances,
          lastSeenAt: row.lastSeenAt,
        },
      }),
  );

  await executeInBatches(input.snapshotUpserts, (tx, row) =>
    tx
      .insert(cannibalizationCaseSnapshots)
      .values(row)
      .onConflictDoUpdate({
        target: [
          cannibalizationCaseSnapshots.caseId,
          cannibalizationCaseSnapshots.dateRange,
          cannibalizationCaseSnapshots.windowStart,
          cannibalizationCaseSnapshots.windowEnd,
        ],
        set: {
          classification: row.classification,
          severity: row.severity,
          confidenceLevel: row.confidenceLevel,
          confidenceScore: row.confidenceScore,
          isHypothesis: row.isHypothesis,
          dataSource: row.dataSource,
          gscTotalClicks: row.gscTotalClicks,
          gscTotalImpressions: row.gscTotalImpressions,
          urlCount: row.urlCount,
          primaryUrlShare: row.primaryUrlShare,
          secondaryUrlShare: row.secondaryUrlShare,
          rankTrackingSwitchCount: row.rankTrackingSwitchCount,
          rankTrackingSnapshotCount: row.rankTrackingSnapshotCount,
          rankTrackingLatestUrl: row.rankTrackingLatestUrl,
          rankTrackingLatestPosition: row.rankTrackingLatestPosition,
          latestRankSignalAt: row.latestRankSignalAt,
          recommendation: row.recommendation,
          evaluatedAt: row.evaluatedAt,
        },
      }),
  );

  await executeInBatches(input.snapshotIdsToClearUrls, (tx, snapshotId) =>
    tx
      .delete(cannibalizationSnapshotUrls)
      .where(eq(cannibalizationSnapshotUrls.snapshotId, snapshotId)),
  );

  await executeInBatches(input.snapshotUrlInserts, (tx, row) =>
    tx.insert(cannibalizationSnapshotUrls).values(row).onConflictDoNothing(),
  );

  await executeInBatches(input.systemReopenReviews, (tx, row) =>
    tx.insert(cannibalizationCaseReviews).values(row).onConflictDoNothing(),
  );
}

async function recordHumanReview(input: {
  projectId: string;
  caseId: string;
  caseUpdate: {
    status: CannibalizationCaseRow["status"];
    primaryUrl: string | null;
    responsible: string;
    suggestedAction: string;
    latestHumanDecision: CannibalizationCaseRow["latestHumanDecision"];
    lastReviewedAt: string;
    resolvedAt: string | null;
    lastResolvedWindowEnd: string | null;
    lastReopenedAt: string | null;
    reopenedCount: number;
    updatedAt: string;
  };
  reviewRow: NewCannibalizationCaseReviewRow;
}): Promise<void> {
  await runBatch((tx) => {
    const statements: Promise<unknown>[] = [
      tx
        .update(cannibalizationCases)
        .set(input.caseUpdate)
        .where(
          and(
            eq(cannibalizationCases.projectId, input.projectId),
            eq(cannibalizationCases.id, input.caseId),
          ),
        ),
      tx
        .update(cannibalizationCaseUrls)
        .set({ isPrimary: false })
        .where(eq(cannibalizationCaseUrls.caseId, input.caseId)),
      tx.insert(cannibalizationCaseReviews).values(input.reviewRow),
    ];

    if (input.caseUpdate.primaryUrl) {
      statements.push(
        tx
          .update(cannibalizationCaseUrls)
          .set({ isPrimary: true })
          .where(
            and(
              eq(cannibalizationCaseUrls.caseId, input.caseId),
              eq(cannibalizationCaseUrls.url, input.caseUpdate.primaryUrl),
            ),
          ),
      );
    }

    return statements;
  });
}

export const CannibalizationHistoryRepository = {
  getCasesByProject,
  getCaseByIdForProject,
  getCaseUrlsByCaseIds,
  getSnapshotsByProject,
  getSnapshotsByCaseId,
  getSnapshotUrlsBySnapshotIds,
  getReviewsByProject,
  getReviewsByCaseId,
  persistSyncedWindow,
  recordHumanReview,
};
