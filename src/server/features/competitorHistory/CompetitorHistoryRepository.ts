import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { chunk, sort } from "remeda";
import { db } from "@/db";
import { DB_BATCH_SIZE, runBatch } from "@/db/runBatch";
import {
  competitorSeriesPoints,
  rankCheckRuns,
  rankSnapshots,
  rankTrackingConfigs,
  rankTrackingKeywords,
} from "@/db/schema";
import { normalizeGapDomain, normalizeGapKeyword } from "@/shared/keywordGap";
import type { CompetitorSeriesStatus } from "@/types/schemas/competitorHistory";
import type { KeywordGapDevice } from "@/types/schemas/keywordGap";

export type SeriesPointInsert = Omit<
  typeof competitorSeriesPoints.$inferInsert,
  "id" | "projectId" | "createdAt"
>;

// 14 bound columns per row; D1 caps a statement at ~100 parameters (6 * 14 = 84).
const ROWS_PER_STATEMENT = 6;

const STATUS_PRIORITY: Record<CompetitorSeriesStatus, number> = {
  ranked: 3,
  not_ranked: 2,
  collection_failed: 1,
};

function toMs(timestamp: string): number {
  const iso = timestamp.includes("T")
    ? timestamp
    : `${timestamp.replace(" ", "T")}Z`;
  return new Date(iso).getTime();
}

function shouldReplacePoint(
  prev: SeriesPointInsert,
  next: SeriesPointInsert,
): boolean {
  const prevPrio = STATUS_PRIORITY[prev.status];
  const nextPrio = STATUS_PRIORITY[next.status];
  if (nextPrio !== prevPrio) return nextPrio > prevPrio;
  if (next.status === "ranked") {
    if (prev.position == null) return next.position != null;
    if (next.position != null && next.position < prev.position) return true;
  }
  return false;
}

function deduplicatePoints(rows: SeriesPointInsert[]): SeriesPointInsert[] {
  const byKey = new Map<string, SeriesPointInsert>();
  for (const raw of rows) {
    const domain = normalizeGapDomain(raw.domain);
    const normalizedKeyword = normalizeGapKeyword(
      raw.normalizedKeyword || raw.keyword,
    );
    const languageCode = raw.languageCode.trim().toLowerCase();
    if (!domain || !normalizedKeyword) continue;

    const row: SeriesPointInsert = {
      ...raw,
      domain,
      keyword: raw.keyword.trim(),
      normalizedKeyword,
      languageCode,
    };
    const key = [
      row.domain,
      row.normalizedKeyword,
      row.locationCode,
      row.languageCode,
      row.device,
      row.capturedDate,
    ].join("\u0000");

    const prev = byKey.get(key);
    if (!prev || shouldReplacePoint(prev, row)) {
      byKey.set(key, row);
    }
  }
  return [...byKey.values()];
}

/**
 * Idempotent per day: a repeated collection overwrites the same rows without
 * creating duplicates, and never downgrades a known observation (`ranked` or
 * `not_ranked`) to `collection_failed` on the same day.
 */
async function upsertPoints(
  projectId: string,
  rows: SeriesPointInsert[],
): Promise<number> {
  const deduped = deduplicatePoints(rows);
  if (deduped.length === 0) return 0;

  const createdAt = new Date().toISOString();
  const rowChunks = chunk(deduped, ROWS_PER_STATEMENT);
  const keepExistingOnFailure = sql`excluded.status = 'collection_failed' AND ${competitorSeriesPoints.status} != 'collection_failed'`;

  for (const statementBatch of chunk(rowChunks, DB_BATCH_SIZE)) {
    await runBatch((tx) =>
      statementBatch.map((part) =>
        tx
          .insert(competitorSeriesPoints)
          .values(
            part.map((row) => ({
              ...row,
              id: crypto.randomUUID(),
              projectId,
              createdAt,
            })),
          )
          .onConflictDoUpdate({
            target: [
              competitorSeriesPoints.projectId,
              competitorSeriesPoints.domain,
              competitorSeriesPoints.normalizedKeyword,
              competitorSeriesPoints.locationCode,
              competitorSeriesPoints.languageCode,
              competitorSeriesPoints.device,
              competitorSeriesPoints.capturedDate,
            ],
            set: {
              keyword: sql`CASE WHEN ${keepExistingOnFailure} THEN ${competitorSeriesPoints.keyword} ELSE excluded.keyword END`,
              status: sql`CASE WHEN ${keepExistingOnFailure} THEN ${competitorSeriesPoints.status} ELSE excluded.status END`,
              position: sql`CASE WHEN ${keepExistingOnFailure} THEN ${competitorSeriesPoints.position} ELSE excluded.position END`,
              url: sql`CASE WHEN ${keepExistingOnFailure} THEN ${competitorSeriesPoints.url} ELSE excluded.url END`,
              source: sql`CASE WHEN ${keepExistingOnFailure} THEN ${competitorSeriesPoints.source} ELSE excluded.source END`,
            },
          }),
      ),
    );
  }
  return deduped.length;
}

async function listPoints(input: {
  projectId: string;
  locationCode: number;
  languageCode: string;
  device: KeywordGapDevice;
  dates: string[];
  domains?: string[];
}) {
  if (input.dates.length === 0) return [];
  const normalizedDomains =
    input.domains
      ?.map((d) => normalizeGapDomain(d))
      .filter((d): d is string => Boolean(d)) ?? [];
  if (
    input.domains &&
    input.domains.length > 0 &&
    normalizedDomains.length === 0
  ) {
    return [];
  }

  return db
    .select()
    .from(competitorSeriesPoints)
    .where(
      and(
        eq(competitorSeriesPoints.projectId, input.projectId),
        eq(competitorSeriesPoints.locationCode, input.locationCode),
        eq(
          competitorSeriesPoints.languageCode,
          input.languageCode.trim().toLowerCase(),
        ),
        eq(competitorSeriesPoints.device, input.device),
        inArray(competitorSeriesPoints.capturedDate, input.dates),
        normalizedDomains.length > 0
          ? inArray(competitorSeriesPoints.domain, normalizedDomains)
          : undefined,
      ),
    );
}

/**
 * Reads compatible national rank-tracking history for the project and domains,
 * preserving the distinction between `ranked`, `not_ranked` (checked, null
 * position), and `collection_failed` (failed run or missing snapshot in a full
 * run). Never makes external calls.
 */
async function listCompatibleTrackerHistory(input: {
  projectId: string;
  domains: string[];
  locationCode: number;
  languageCode: string;
  device: KeywordGapDevice;
}): Promise<SeriesPointInsert[]> {
  const wantedDomains = new Set(
    input.domains
      .map((d) => normalizeGapDomain(d))
      .filter((d): d is string => Boolean(d)),
  );
  if (wantedDomains.size === 0) return [];

  const languageCode = input.languageCode.trim().toLowerCase();
  const configs = await db
    .select({
      id: rankTrackingConfigs.id,
      domain: rankTrackingConfigs.domain,
      devices: rankTrackingConfigs.devices,
    })
    .from(rankTrackingConfigs)
    .where(
      and(
        eq(rankTrackingConfigs.projectId, input.projectId),
        eq(rankTrackingConfigs.locationCode, input.locationCode),
        eq(rankTrackingConfigs.languageCode, languageCode),
        isNull(rankTrackingConfigs.locationName),
      ),
    );

  const matchingConfigs = configs
    .map((cfg) => ({
      ...cfg,
      normalizedDomain: normalizeGapDomain(cfg.domain),
    }))
    .filter((cfg): cfg is typeof cfg & { normalizedDomain: string } => {
      if (!cfg.normalizedDomain || !wantedDomains.has(cfg.normalizedDomain)) {
        return false;
      }
      if (input.device === "desktop") return cfg.devices !== "mobile";
      if (input.device === "mobile") return cfg.devices !== "desktop";
      return true;
    });
  if (matchingConfigs.length === 0) return [];

  const configById = new Map(matchingConfigs.map((cfg) => [cfg.id, cfg]));
  const configIds = matchingConfigs.map((cfg) => cfg.id);

  const runs: Array<{
    id: string;
    configId: string;
    status: "pending" | "running" | "completed" | "failed";
    isSubsetRun: boolean;
    startedAt: string;
    completedAt: string | null;
  }> = [];
  const trackedKeywords: Array<{
    id: string;
    configId: string;
    keyword: string;
    createdAt: string;
  }> = [];

  for (const ids of chunk(configIds, DB_BATCH_SIZE)) {
    const [runBatchRows, keywordBatchRows] = await Promise.all([
      db
        .select({
          id: rankCheckRuns.id,
          configId: rankCheckRuns.configId,
          status: rankCheckRuns.status,
          isSubsetRun: rankCheckRuns.isSubsetRun,
          startedAt: rankCheckRuns.startedAt,
          completedAt: rankCheckRuns.completedAt,
        })
        .from(rankCheckRuns)
        .where(
          and(
            eq(rankCheckRuns.projectId, input.projectId),
            inArray(rankCheckRuns.configId, ids),
            inArray(rankCheckRuns.status, ["completed", "failed"]),
          ),
        )
        .orderBy(asc(rankCheckRuns.startedAt)),
      db
        .select({
          id: rankTrackingKeywords.id,
          configId: rankTrackingKeywords.configId,
          keyword: rankTrackingKeywords.keyword,
          createdAt: rankTrackingKeywords.createdAt,
        })
        .from(rankTrackingKeywords)
        .where(inArray(rankTrackingKeywords.configId, ids)),
    ]);
    runs.push(...runBatchRows);
    trackedKeywords.push(...keywordBatchRows);
  }
  if (runs.length === 0) return [];

  const completedRunIds = runs
    .filter((run) => run.status === "completed")
    .map((run) => run.id);

  const snapshots: Array<{
    runId: string;
    trackingKeywordId: string;
    keyword: string;
    device: "desktop" | "mobile";
    position: number | null;
    url: string | null;
    checkedAt: string;
  }> = [];

  for (const runIds of chunk(completedRunIds, DB_BATCH_SIZE)) {
    const batch = await db
      .select({
        runId: rankSnapshots.runId,
        trackingKeywordId: rankSnapshots.trackingKeywordId,
        keyword: rankSnapshots.keyword,
        device: rankSnapshots.device,
        position: rankSnapshots.position,
        url: rankSnapshots.url,
        checkedAt: rankSnapshots.checkedAt,
      })
      .from(rankSnapshots)
      .where(
        and(
          inArray(rankSnapshots.runId, runIds),
          input.device !== "all"
            ? eq(rankSnapshots.device, input.device)
            : undefined,
        ),
      );
    snapshots.push(...batch);
  }

  const keywordsByConfig = new Map<string, typeof trackedKeywords>();
  for (const kw of trackedKeywords) {
    const list = keywordsByConfig.get(kw.configId) ?? [];
    list.push(kw);
    keywordsByConfig.set(kw.configId, list);
  }

  const snapshotsByRun = new Map<string, typeof snapshots>();
  for (const snap of snapshots) {
    const list = snapshotsByRun.get(snap.runId) ?? [];
    list.push(snap);
    snapshotsByRun.set(snap.runId, list);
  }

  const points: SeriesPointInsert[] = [];
  for (const run of runs) {
    const cfg = configById.get(run.configId);
    if (!cfg) continue;

    const runDate = (run.completedAt ?? run.startedAt).slice(0, 10);
    const runStartMs = toMs(run.startedAt);
    const configKeywords = keywordsByConfig.get(run.configId) ?? [];

    if (run.status === "failed") {
      for (const kw of configKeywords) {
        if (toMs(kw.createdAt) > runStartMs) continue;
        points.push({
          domain: cfg.normalizedDomain,
          keyword: kw.keyword,
          normalizedKeyword: normalizeGapKeyword(kw.keyword),
          locationCode: input.locationCode,
          languageCode,
          device: input.device,
          capturedDate: runDate,
          status: "collection_failed",
          position: null,
          url: null,
          source: "rank_tracking",
        });
      }
      continue;
    }

    const expectedDevices: Array<"desktop" | "mobile"> =
      input.device !== "all"
        ? [input.device]
        : cfg.devices === "both"
          ? ["desktop", "mobile"]
          : [cfg.devices];

    const runSnaps = snapshotsByRun.get(run.id) ?? [];
    const snapsByKeywordId = new Map<string, typeof runSnaps>();
    for (const snap of runSnaps) {
      const list = snapsByKeywordId.get(snap.trackingKeywordId) ?? [];
      list.push(snap);
      snapsByKeywordId.set(snap.trackingKeywordId, list);
    }

    // Include every snapshot recorded in this completed run (even if keyword was
    // later removed from tracking).
    for (const kwSnaps of snapsByKeywordId.values()) {
      const sample = kwSnaps[0];
      if (!sample) continue;
      const capturedDate = sample.checkedAt.slice(0, 10);
      const ranked = sort(
        kwSnaps.filter(
          (s): s is typeof s & { position: number } => s.position !== null,
        ),
        (a, b) => a.position - b.position,
      )[0];
      const coveredDevices = new Set(kwSnaps.map((s) => s.device));
      const allExpectedChecked = expectedDevices.every((dev) =>
        coveredDevices.has(dev),
      );

      let status: CompetitorSeriesStatus;
      if (ranked) status = "ranked";
      else if (run.isSubsetRun || allExpectedChecked) status = "not_ranked";
      else status = "collection_failed";

      points.push({
        domain: cfg.normalizedDomain,
        keyword: sample.keyword,
        normalizedKeyword: normalizeGapKeyword(sample.keyword),
        locationCode: input.locationCode,
        languageCode,
        device: input.device,
        capturedDate,
        status,
        position: ranked?.position ?? null,
        url: ranked?.url ?? null,
        source: "rank_tracking",
      });
    }

    // In a full run, any keyword that already existed when the run started but
    // produced no snapshot is a failed check, not a ranking exit.
    if (!run.isSubsetRun) {
      for (const kw of configKeywords) {
        if (toMs(kw.createdAt) > runStartMs) continue;
        if (snapsByKeywordId.has(kw.id)) continue;
        points.push({
          domain: cfg.normalizedDomain,
          keyword: kw.keyword,
          normalizedKeyword: normalizeGapKeyword(kw.keyword),
          locationCode: input.locationCode,
          languageCode,
          device: input.device,
          capturedDate: runDate,
          status: "collection_failed",
          position: null,
          url: null,
          source: "rank_tracking",
        });
      }
    }
  }

  return deduplicatePoints(points);
}

export const CompetitorHistoryRepository = {
  upsertPoints,
  listPoints,
  listCompatibleTrackerHistory,
};
