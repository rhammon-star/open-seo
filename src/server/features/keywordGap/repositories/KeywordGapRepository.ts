import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { DB_BATCH_SIZE } from "@/db/runBatch";
import {
  projectCompetitors,
  rankCheckRuns,
  rankSnapshots,
  rankTrackingConfigs,
  rankTrackingKeywords,
} from "@/db/schema";
import { buildCacheKey, getCached, setCached } from "@/server/lib/r2-cache";
import { normalizeGapDomain } from "@/shared/keywordGap";
import type { DomainKeywordEntry } from "@/server/features/keywordGap/services/keywordGapAnalysis";
import type {
  KeywordGapDevice,
  KeywordGapSampleStatus,
} from "@/types/schemas/keywordGap";

const KEYWORD_GAP_CACHE_TTL_SECONDS = 12 * 60 * 60;

const cachedRankedKeywordsSchema = z.object({
  domain: z.string(),
  totalCount: z.number().nullable(),
  keywords: z.array(
    z.object({
      keyword: z.string(),
      position: z.number().nullable(),
      url: z.string().nullable(),
      searchVolume: z.number().nullable(),
      cpc: z.number().nullable(),
      keywordDifficulty: z.number().nullable(),
    }),
  ),
});

export type CachedRankedKeywordsPayload = z.infer<
  typeof cachedRankedKeywordsSchema
>;

async function getProjectCompetitors(
  projectId: string,
): Promise<Array<{ domain: string; name: string | null }>> {
  return db
    .select({
      domain: projectCompetitors.domain,
      name: projectCompetitors.name,
    })
    .from(projectCompetitors)
    .where(eq(projectCompetitors.projectId, projectId))
    .orderBy(asc(projectCompetitors.domain));
}

async function getRankTrackingKeywordsForDomain(input: {
  projectId: string;
  domain: string;
  locationCode: number;
  languageCode: string;
  device: KeywordGapDevice;
}): Promise<DomainKeywordEntry[]> {
  const normalizedTarget = normalizeGapDomain(input.domain);
  if (!normalizedTarget) return [];

  const configs = await db
    .select({
      id: rankTrackingConfigs.id,
      domain: rankTrackingConfigs.domain,
      locationCode: rankTrackingConfigs.locationCode,
      languageCode: rankTrackingConfigs.languageCode,
    })
    .from(rankTrackingConfigs)
    .where(
      and(
        eq(rankTrackingConfigs.projectId, input.projectId),
        eq(rankTrackingConfigs.isActive, true),
        eq(rankTrackingConfigs.locationCode, input.locationCode),
        eq(rankTrackingConfigs.languageCode, input.languageCode),
      ),
    );

  const matchingConfigIds = configs
    .filter((c) => normalizeGapDomain(c.domain) === normalizedTarget)
    .map((c) => c.id);
  if (matchingConfigIds.length === 0) return [];

  const trackedKeywords: Array<{
    id: string;
    keyword: string;
    searchVolume: number | null;
    keywordDifficulty: number | null;
    cpc: number | null;
  }> = [];

  for (let i = 0; i < matchingConfigIds.length; i += DB_BATCH_SIZE) {
    const chunk = matchingConfigIds.slice(i, i + DB_BATCH_SIZE);
    const batch = await db
      .select({
        id: rankTrackingKeywords.id,
        keyword: rankTrackingKeywords.keyword,
        searchVolume: rankTrackingKeywords.searchVolume,
        keywordDifficulty: rankTrackingKeywords.keywordDifficulty,
        cpc: rankTrackingKeywords.cpc,
      })
      .from(rankTrackingKeywords)
      .where(inArray(rankTrackingKeywords.configId, chunk));
    trackedKeywords.push(...batch);
  }

  if (trackedKeywords.length === 0) return [];
  const metaByKeywordId = new Map(trackedKeywords.map((k) => [k.id, k]));

  const conditions = [
    eq(rankCheckRuns.projectId, input.projectId),
    eq(rankCheckRuns.status, "completed"),
  ];
  if (input.device !== "all") {
    conditions.push(eq(rankSnapshots.device, input.device));
  }

  const snapshots: Array<{
    trackingKeywordId: string;
    keyword: string;
    position: number | null;
    url: string | null;
  }> = [];

  for (let i = 0; i < matchingConfigIds.length; i += DB_BATCH_SIZE) {
    const chunk = matchingConfigIds.slice(i, i + DB_BATCH_SIZE);
    const batch = await db
      .select({
        trackingKeywordId: rankSnapshots.trackingKeywordId,
        keyword: rankSnapshots.keyword,
        position: rankSnapshots.position,
        url: rankSnapshots.url,
      })
      .from(rankSnapshots)
      .innerJoin(rankCheckRuns, eq(rankSnapshots.runId, rankCheckRuns.id))
      .where(and(...conditions, inArray(rankCheckRuns.configId, chunk)))
      .orderBy(desc(rankSnapshots.checkedAt))
      .limit(500);
    snapshots.push(...batch);
  }

  const bestByKeyword = new Map<string, DomainKeywordEntry>();
  for (const snap of snapshots) {
    if (snap.position === null) continue;
    const key = snap.keyword.trim().toLowerCase();
    // Snapshots come newest first: the latest ranked check represents the term.
    if (bestByKeyword.has(key)) continue;
    const meta = metaByKeywordId.get(snap.trackingKeywordId);
    bestByKeyword.set(key, {
      keyword: snap.keyword,
      position: snap.position,
      url: snap.url,
      searchVolume: meta?.searchVolume ?? null,
      cpc: meta?.cpc ?? null,
      keywordDifficulty: meta?.keywordDifficulty ?? null,
      source: "rank_tracking",
    });
  }

  return [...bestByKeyword.values()];
}

async function buildRankedCacheKey(input: {
  organizationId: string;
  projectId: string;
  domain: string;
  locationCode: number;
  languageCode: string;
}): Promise<string> {
  return buildCacheKey("keyword-gap:ranked-keywords:v1", {
    organizationId: input.organizationId,
    projectId: input.projectId,
    domain: input.domain,
    locationCode: input.locationCode,
    languageCode: input.languageCode,
  });
}

async function getCachedRankedKeywords(input: {
  organizationId: string;
  projectId: string;
  domain: string;
  locationCode: number;
  languageCode: string;
}): Promise<{
  entries: DomainKeywordEntry[];
  totalCount: number | null;
  sampleStatus: KeywordGapSampleStatus;
} | null> {
  try {
    const cacheKey = await buildRankedCacheKey(input);
    const parsed = cachedRankedKeywordsSchema.safeParse(
      await getCached(cacheKey),
    );
    if (!parsed.success) return null;

    const total = parsed.data.totalCount;
    const sampleStatus: KeywordGapSampleStatus =
      total !== null && parsed.data.keywords.length >= total
        ? "complete"
        : "partial";

    return {
      entries: parsed.data.keywords.map((k) => ({
        ...k,
        source: "dataforseo_ranked_keywords",
      })),
      totalCount: total,
      sampleStatus,
    };
  } catch {
    return null;
  }
}

async function saveCachedRankedKeywords(input: {
  organizationId: string;
  projectId: string;
  domain: string;
  locationCode: number;
  languageCode: string;
  payload: CachedRankedKeywordsPayload;
}): Promise<void> {
  const cacheKey = await buildRankedCacheKey(input);
  await setCached(cacheKey, input.payload, KEYWORD_GAP_CACHE_TTL_SECONDS);
}

export const KeywordGapRepository = {
  getProjectCompetitors,
  getRankTrackingKeywordsForDomain,
  getCachedRankedKeywords,
  saveCachedRankedKeywords,
};
