import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { DB_BATCH_SIZE } from "@/db/runBatch";
import {
  rankCheckRuns,
  rankSnapshots,
  rankTrackingConfigs,
  rankTrackingKeywords,
} from "@/db/schema";

export type CannibalizationConfigRow = {
  id: string;
  projectId: string;
  domain: string;
  locationCode: number;
  languageCode: string;
  locationName: string | null;
  devices: "both" | "desktop" | "mobile";
};

export type CannibalizationTrackedKeywordRow = {
  id: string;
  configId: string;
  keyword: string;
};

export type CannibalizationRankSnapshotRow = {
  configId: string;
  trackingKeywordId: string;
  keyword: string;
  device: "desktop" | "mobile";
  position: number | null;
  url: string | null;
  checkedAt: string;
};

async function getActiveConfigsForProject(
  projectId: string,
  configId?: string,
): Promise<CannibalizationConfigRow[]> {
  const conditions = [
    eq(rankTrackingConfigs.projectId, projectId),
    eq(rankTrackingConfigs.isActive, true),
  ];
  if (configId) {
    conditions.push(eq(rankTrackingConfigs.id, configId));
  }

  return db
    .select({
      id: rankTrackingConfigs.id,
      projectId: rankTrackingConfigs.projectId,
      domain: rankTrackingConfigs.domain,
      locationCode: rankTrackingConfigs.locationCode,
      languageCode: rankTrackingConfigs.languageCode,
      locationName: rankTrackingConfigs.locationName,
      devices: rankTrackingConfigs.devices,
    })
    .from(rankTrackingConfigs)
    .where(and(...conditions))
    .orderBy(asc(rankTrackingConfigs.createdAt));
}

async function getTrackedKeywordsForConfigs(
  configIds: string[],
): Promise<CannibalizationTrackedKeywordRow[]> {
  if (configIds.length === 0) return [];

  const rows: CannibalizationTrackedKeywordRow[] = [];
  for (let i = 0; i < configIds.length; i += DB_BATCH_SIZE) {
    const chunk = configIds.slice(i, i + DB_BATCH_SIZE);
    const batch = await db
      .select({
        id: rankTrackingKeywords.id,
        configId: rankTrackingKeywords.configId,
        keyword: rankTrackingKeywords.keyword,
      })
      .from(rankTrackingKeywords)
      .where(inArray(rankTrackingKeywords.configId, chunk))
      .orderBy(asc(rankTrackingKeywords.createdAt));
    rows.push(...batch);
  }
  return rows;
}

async function getCompletedSnapshotsForProjectSince(
  projectId: string,
  configIds: string[],
  sinceTimestamp: string,
): Promise<CannibalizationRankSnapshotRow[]> {
  if (configIds.length === 0) return [];

  const rows: CannibalizationRankSnapshotRow[] = [];
  // Keep IN-list parameters well within SQLite/D1's 100-bind ceiling alongside
  // projectId, status, and sinceTimestamp.
  for (let i = 0; i < configIds.length; i += DB_BATCH_SIZE) {
    const chunk = configIds.slice(i, i + DB_BATCH_SIZE);
    const batch = await db
      .select({
        configId: rankCheckRuns.configId,
        trackingKeywordId: rankSnapshots.trackingKeywordId,
        keyword: rankSnapshots.keyword,
        device: rankSnapshots.device,
        position: rankSnapshots.position,
        url: rankSnapshots.url,
        checkedAt: rankSnapshots.checkedAt,
      })
      .from(rankSnapshots)
      .innerJoin(rankCheckRuns, eq(rankSnapshots.runId, rankCheckRuns.id))
      .where(
        and(
          eq(rankCheckRuns.projectId, projectId),
          eq(rankCheckRuns.status, "completed"),
          inArray(rankCheckRuns.configId, chunk),
          gte(rankSnapshots.checkedAt, sinceTimestamp),
        ),
      )
      .orderBy(asc(rankSnapshots.checkedAt), asc(rankSnapshots.id));
    rows.push(...batch);
  }
  return rows;
}

async function getCompletedSnapshotsForCaseBetween(input: {
  projectId: string;
  configId: string;
  sinceTimestamp: string;
  untilTimestamp: string;
}): Promise<CannibalizationRankSnapshotRow[]> {
  return db
    .select({
      configId: rankCheckRuns.configId,
      trackingKeywordId: rankSnapshots.trackingKeywordId,
      keyword: rankSnapshots.keyword,
      device: rankSnapshots.device,
      position: rankSnapshots.position,
      url: rankSnapshots.url,
      checkedAt: rankSnapshots.checkedAt,
    })
    .from(rankSnapshots)
    .innerJoin(rankCheckRuns, eq(rankSnapshots.runId, rankCheckRuns.id))
    .where(
      and(
        eq(rankCheckRuns.projectId, input.projectId),
        eq(rankCheckRuns.status, "completed"),
        eq(rankCheckRuns.configId, input.configId),
        gte(rankSnapshots.checkedAt, input.sinceTimestamp),
        lte(rankSnapshots.checkedAt, input.untilTimestamp),
      ),
    )
    .orderBy(asc(rankSnapshots.checkedAt), asc(rankSnapshots.id));
}

export const CannibalizationRepository = {
  getActiveConfigsForProject,
  getTrackedKeywordsForConfigs,
  getCompletedSnapshotsForProjectSince,
  getCompletedSnapshotsForCaseBetween,
};
