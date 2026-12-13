import { and, desc, eq, gte, inArray, lte, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  aiMatches,
  aiObservations,
  aiRuns,
  aiSources,
  backlinkSnapshots,
  rankCheckRuns,
  rankSnapshots,
  rankTrackingConfigs,
} from "@/db/schema";
import { toRankTrackingTimestamp } from "@/server/features/rank-tracking/rankTrackingTimestamps";
import type { AiEngine } from "@/shared/ai-visibility";

const CHUNK = 90;

function chunks<T>(items: T[]): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK)
    result.push(items.slice(i, i + CHUNK));
  return result;
}

/** One row per AI answer in finished runs, with the own brand's result. */
async function listAiObservations(input: {
  projectId: string;
  fromIso: string;
  toIso: string;
  engine?: AiEngine;
  locationCode?: number;
}) {
  return db
    .select({
      observationId: aiObservations.id,
      engine: aiObservations.engine,
      status: aiObservations.status,
      hasAnswer:
        sql<number>`CASE WHEN ${aiObservations.answerMarkdown} IS NULL THEN 0 ELSE 1 END`.mapWith(
          Number,
        ),
      createdAt: aiRuns.createdAt,
      locationCode: aiRuns.locationCode,
      languageCode: aiRuns.languageCode,
      mentioned: aiMatches.mentioned,
      cited: aiMatches.cited,
    })
    .from(aiObservations)
    .innerJoin(aiRuns, eq(aiRuns.id, aiObservations.runId))
    .leftJoin(
      aiMatches,
      and(
        eq(aiMatches.observationId, aiObservations.id),
        eq(aiMatches.own, true),
      ),
    )
    .where(
      and(
        eq(aiRuns.projectId, input.projectId),
        notInArray(aiRuns.status, ["queued", "running"]),
        gte(aiRuns.createdAt, input.fromIso),
        lte(aiRuns.createdAt, input.toIso),
        // Prompts naming the brand would always mention it.
        eq(aiObservations.branded, false),
        input.engine ? eq(aiObservations.engine, input.engine) : undefined,
        input.locationCode
          ? eq(aiRuns.locationCode, input.locationCode)
          : undefined,
      ),
    )
    .orderBy(desc(aiRuns.createdAt))
    .limit(20_000);
}

async function listAiSources(observationIds: string[]) {
  const rows = [];
  for (const ids of chunks(observationIds)) {
    rows.push(
      ...(await db
        .select({
          observationId: aiSources.observationId,
          url: aiSources.url,
          domain: aiSources.domain,
        })
        .from(aiSources)
        .where(inArray(aiSources.observationId, ids))),
    );
  }
  return rows;
}

/** Completed full runs of the project's configs; subset runs miss keywords. */
async function listRankRuns(input: {
  projectId: string;
  from: Date;
  to: Date;
  locationCode?: number;
}) {
  return db
    .select({
      runId: rankCheckRuns.id,
      configId: rankCheckRuns.configId,
      startedAt: rankCheckRuns.startedAt,
      keywordsTotal: rankCheckRuns.keywordsTotal,
    })
    .from(rankCheckRuns)
    .innerJoin(
      rankTrackingConfigs,
      eq(rankTrackingConfigs.id, rankCheckRuns.configId),
    )
    .where(
      and(
        eq(rankCheckRuns.projectId, input.projectId),
        eq(rankTrackingConfigs.projectId, input.projectId),
        eq(rankCheckRuns.status, "completed"),
        eq(rankCheckRuns.isSubsetRun, false),
        gte(rankCheckRuns.startedAt, toRankTrackingTimestamp(input.from)),
        lte(rankCheckRuns.startedAt, toRankTrackingTimestamp(input.to)),
        input.locationCode
          ? eq(rankTrackingConfigs.locationCode, input.locationCode)
          : undefined,
      ),
    )
    .orderBy(rankCheckRuns.startedAt)
    .limit(1_000);
}

async function listRankSnapshots(
  runIds: string[],
  device?: "desktop" | "mobile",
) {
  const rows = [];
  for (const ids of chunks(runIds)) {
    rows.push(
      ...(await db
        .select({
          runId: rankSnapshots.runId,
          trackingKeywordId: rankSnapshots.trackingKeywordId,
          device: rankSnapshots.device,
          position: rankSnapshots.position,
        })
        .from(rankSnapshots)
        .where(
          and(
            inArray(rankSnapshots.runId, ids),
            device ? eq(rankSnapshots.device, device) : undefined,
          ),
        )),
    );
  }
  return rows;
}

/** Newest stored backlink snapshot captured at or before `before`. */
async function getBacklinkSnapshotAt(projectId: string, before: Date) {
  const [row] = await db
    .select({
      capturedAt: backlinkSnapshots.capturedAt,
      backlinks: backlinkSnapshots.backlinks,
      referringDomains: backlinkSnapshots.referringDomains,
    })
    .from(backlinkSnapshots)
    .where(
      and(
        eq(backlinkSnapshots.projectId, projectId),
        lte(backlinkSnapshots.capturedAt, toRankTrackingTimestamp(before)),
      ),
    )
    .orderBy(desc(backlinkSnapshots.capturedAt))
    .limit(1);
  return row ?? null;
}

export const SearchOverviewRepository = {
  listAiObservations,
  listAiSources,
  listRankRuns,
  listRankSnapshots,
  getBacklinkSnapshotAt,
};
