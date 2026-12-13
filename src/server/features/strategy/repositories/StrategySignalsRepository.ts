import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { DB_BATCH_SIZE } from "@/db/runBatch";
import {
  cannibalizationCaseUrls,
  cannibalizationCases,
  rankCheckRuns,
  rankSnapshots,
  rankTrackingConfigs,
} from "@/db/schema";
import { PersonalDifficultyRepository } from "@/server/features/personalDifficulty/repositories/PersonalDifficultyRepository";
import { domainsMatch } from "@/shared/personalDifficulty";
import { normalizeStrategyTargetUrl } from "@/shared/strategy";
import type { PersonalDifficultySerpItem } from "@/types/schemas/personalDifficulty";
import type { StrategyCannibalizationSignal } from "@/types/schemas/strategy";

export type StrategyRankingSignal = {
  position: number;
  url: string | null;
  checkedAt: string;
};

const QUERY_CHUNK_SIZE = 80;
const SERP_CACHE_MAX_KEYWORDS = 60;
const SERP_CACHE_CONCURRENCY = 8;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function listOpenCannibalizationSignals(
  projectId: string,
  projectDomain: string | null,
): Promise<StrategyCannibalizationSignal[]> {
  const cases = await db
    .select({
      id: cannibalizationCases.id,
      query: cannibalizationCases.query,
      normalizedQuery: cannibalizationCases.normalizedQuery,
      severity: cannibalizationCases.latestSeverity,
      classification: cannibalizationCases.latestClassification,
      primaryUrl: cannibalizationCases.primaryUrl,
    })
    .from(cannibalizationCases)
    .where(
      and(
        eq(cannibalizationCases.projectId, projectId),
        inArray(cannibalizationCases.status, [
          "open",
          "in_progress",
          "monitoring",
          "reopened",
        ]),
        inArray(cannibalizationCases.latestClassification, [
          "probable_conflict",
          "duplication",
        ]),
      ),
    );

  if (cases.length === 0) return [];

  const urlsByCase = new Map<string, string[]>();
  for (const idChunk of chunk(
    cases.map((item) => item.id),
    DB_BATCH_SIZE,
  )) {
    const rows = await db
      .select({
        caseId: cannibalizationCaseUrls.caseId,
        url: cannibalizationCaseUrls.url,
      })
      .from(cannibalizationCaseUrls)
      .where(
        and(
          inArray(cannibalizationCaseUrls.caseId, idChunk),
          eq(cannibalizationCaseUrls.isActiveInLatest, true),
        ),
      );
    for (const row of rows) {
      const list = urlsByCase.get(row.caseId) ?? [];
      list.push(row.url);
      urlsByCase.set(row.caseId, list);
    }
  }

  return cases.map((item) => {
    const rawUrls = urlsByCase.get(item.id) ?? [];
    if (item.primaryUrl && !rawUrls.includes(item.primaryUrl)) {
      rawUrls.unshift(item.primaryUrl);
    }
    const normalizedUrls = [
      ...new Set(
        rawUrls
          .map((url) => normalizeStrategyTargetUrl(url, projectDomain))
          .filter((url): url is string => Boolean(url)),
      ),
    ];
    return {
      caseId: item.id,
      query: item.query,
      normalizedQuery: item.normalizedQuery,
      severity: item.severity,
      classification: item.classification,
      primaryUrl: item.primaryUrl,
      urls: rawUrls,
      normalizedUrls,
    };
  });
}

async function listLatestRankingSignals(
  projectId: string,
  projectDomain: string | null,
): Promise<Map<string, StrategyRankingSignal>> {
  const configs = await db
    .select({
      id: rankTrackingConfigs.id,
      domain: rankTrackingConfigs.domain,
    })
    .from(rankTrackingConfigs)
    .where(
      and(
        eq(rankTrackingConfigs.projectId, projectId),
        eq(rankTrackingConfigs.isActive, true),
      ),
    );

  const matchingConfigIds = configs
    .filter((cfg) => !projectDomain || domainsMatch(cfg.domain, projectDomain))
    .map((cfg) => cfg.id);

  if (matchingConfigIds.length === 0) return new Map();

  const byKeyword = new Map<string, StrategyRankingSignal>();
  for (const cfgChunk of chunk(matchingConfigIds, QUERY_CHUNK_SIZE)) {
    const rows = await db
      .select({
        keyword: rankSnapshots.keyword,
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
          inArray(rankCheckRuns.configId, cfgChunk),
        ),
      )
      .orderBy(desc(rankSnapshots.checkedAt))
      .limit(1000);

    for (const row of rows) {
      if (row.position === null) continue;
      const key = row.keyword.trim().toLowerCase();
      if (!byKeyword.has(key)) {
        byKeyword.set(key, {
          position: row.position,
          url: row.url,
          checkedAt: row.checkedAt,
        });
      }
    }
  }

  return byKeyword;
}

async function listCachedSerpsForKeywords(input: {
  organizationId: string;
  projectId: string;
  keywords: Array<{
    id: string;
    keyword: string;
    locationCode: number;
    languageCode: string;
  }>;
}): Promise<Map<string, PersonalDifficultySerpItem[]>> {
  const result = new Map<string, PersonalDifficultySerpItem[]>();
  const slice = input.keywords.slice(0, SERP_CACHE_MAX_KEYWORDS);

  for (let i = 0; i < slice.length; i += SERP_CACHE_CONCURRENCY) {
    const batch = slice.slice(i, i + SERP_CACHE_CONCURRENCY);
    const entries = await Promise.all(
      batch.map(async (item) => {
        const serpItems = await PersonalDifficultyRepository.getCachedSerpItems(
          {
            organizationId: input.organizationId,
            projectId: input.projectId,
            keyword: item.keyword,
            locationCode: item.locationCode,
            languageCode: item.languageCode,
          },
        );
        return [item.id, serpItems] as const;
      }),
    );
    for (const [id, serpItems] of entries) {
      if (serpItems.length > 0) result.set(id, serpItems);
    }
  }

  return result;
}

export const StrategySignalsRepository = {
  listOpenCannibalizationSignals,
  listLatestRankingSignals,
  listCachedSerpsForKeywords,
} as const;
