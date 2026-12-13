import { and, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import {
  rankCheckRuns,
  rankSnapshots,
  rankTrackingConfigs,
  rankTrackingKeywords,
} from "@/db/schema";

/** Rank Tracker snapshots of the project's configs in a market since `since`. */
async function listRankSnapshots(input: {
  projectId: string;
  locationCode: number;
  languageCode: string;
  since: string;
}) {
  return db
    .select({
      keyword: rankSnapshots.keyword,
      device: rankSnapshots.device,
      position: rankSnapshots.position,
      url: rankSnapshots.url,
      checkedAt: rankSnapshots.checkedAt,
      searchVolume: rankTrackingKeywords.searchVolume,
    })
    .from(rankSnapshots)
    .innerJoin(rankCheckRuns, eq(rankCheckRuns.id, rankSnapshots.runId))
    .innerJoin(
      rankTrackingConfigs,
      eq(rankTrackingConfigs.id, rankCheckRuns.configId),
    )
    .leftJoin(
      rankTrackingKeywords,
      eq(rankTrackingKeywords.id, rankSnapshots.trackingKeywordId),
    )
    .where(
      and(
        eq(rankCheckRuns.projectId, input.projectId),
        eq(rankTrackingConfigs.projectId, input.projectId),
        eq(rankTrackingConfigs.locationCode, input.locationCode),
        eq(rankTrackingConfigs.languageCode, input.languageCode),
        gte(rankSnapshots.checkedAt, input.since),
      ),
    );
}

export const Top10ActionsRepository = { listRankSnapshots } as const;
