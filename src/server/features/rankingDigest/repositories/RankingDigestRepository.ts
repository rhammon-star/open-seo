import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { rankCheckRuns, rankSnapshots } from "@/db/schema";

const MAX_RUNS = 60;

/**
 * Completed, full (non-subset) runs of one config, newest first. Runs that
 * checked fewer keywords than planned are returned so the caller can discard
 * them as partial samples.
 */
async function getCompletedRuns(input: {
  projectId: string;
  configId: string;
}) {
  return db
    .select({
      id: rankCheckRuns.id,
      startedAt: rankCheckRuns.startedAt,
      keywordsTotal: rankCheckRuns.keywordsTotal,
      keywordsChecked: rankCheckRuns.keywordsChecked,
    })
    .from(rankCheckRuns)
    .where(
      and(
        eq(rankCheckRuns.projectId, input.projectId),
        eq(rankCheckRuns.configId, input.configId),
        eq(rankCheckRuns.status, "completed"),
        eq(rankCheckRuns.isSubsetRun, false),
      ),
    )
    .orderBy(desc(rankCheckRuns.startedAt))
    .limit(MAX_RUNS);
}

/** Snapshot rows of the given runs for one device. Failed checks have no row. */
async function getSnapshots(input: {
  runIds: string[];
  device: "desktop" | "mobile";
}) {
  if (input.runIds.length === 0) return [];
  return db
    .select({
      runId: rankSnapshots.runId,
      keyword: rankSnapshots.keyword,
      position: rankSnapshots.position,
      url: rankSnapshots.url,
    })
    .from(rankSnapshots)
    .where(
      and(
        inArray(rankSnapshots.runId, input.runIds),
        eq(rankSnapshots.device, input.device),
      ),
    );
}

export const RankingDigestRepository = { getCompletedRuns, getSnapshots };
