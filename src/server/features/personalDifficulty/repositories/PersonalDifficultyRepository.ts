import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { DB_BATCH_SIZE } from "@/db/runBatch";
import {
  auditPages,
  audits,
  backlinkSnapshots,
  keywordMetrics,
  rankCheckRuns,
  rankSnapshots,
  rankTrackingConfigs,
  rankTrackingKeywords,
} from "@/db/schema";
import { normalizeBacklinksTarget } from "@/server/lib/dataforseo";
import { buildCacheKey, getCached } from "@/server/lib/r2-cache";
import {
  domainsMatch,
  normalizeDomainInput,
} from "@/shared/personalDifficulty";
import type { PersonalDifficultySerpItem } from "@/types/schemas/personalDifficulty";

const cachedSerpSchema = z.object({
  items: z.array(
    z.object({
      rank: z.number().int(),
      title: z.string().default(""),
      url: z.string().default(""),
      domain: z.string().default(""),
      description: z.string().default(""),
      referringDomains: z.number().nullable().default(null),
      backlinks: z.number().nullable().default(null),
    }),
  ),
});

const cachedBacklinksSchema = z.object({
  overview: z.object({
    summary: z.object({
      backlinks: z.number().nullable(),
      referringDomains: z.number().nullable(),
    }),
  }),
});

const cachedDomainOverviewSchema = z.object({
  hasData: z.boolean(),
  backlinks: z.number().nullable(),
  referringDomains: z.number().nullable(),
});

async function getLatestRankPositionForKeyword(input: {
  projectId: string;
  targetDomain: string;
  keyword: string;
  locationCode: number;
}): Promise<{
  position: number;
  url: string | null;
  checkedAt: string;
} | null> {
  const configs = await db
    .select({
      id: rankTrackingConfigs.id,
      domain: rankTrackingConfigs.domain,
      locationCode: rankTrackingConfigs.locationCode,
    })
    .from(rankTrackingConfigs)
    .where(
      and(
        eq(rankTrackingConfigs.projectId, input.projectId),
        eq(rankTrackingConfigs.isActive, true),
      ),
    );

  const matchingConfigs = configs.filter((c) =>
    domainsMatch(c.domain, input.targetDomain),
  );
  if (matchingConfigs.length === 0) return null;

  const preferredConfigs = matchingConfigs.filter(
    (c) => c.locationCode === input.locationCode,
  );
  const configIds = (
    preferredConfigs.length > 0 ? preferredConfigs : matchingConfigs
  ).map((c) => c.id);

  const normalizedKw = input.keyword.trim().toLowerCase();
  const keywords: Array<{ id: string; keyword: string }> = [];
  for (let i = 0; i < configIds.length; i += DB_BATCH_SIZE) {
    const chunk = configIds.slice(i, i + DB_BATCH_SIZE);
    const batch = await db
      .select({
        id: rankTrackingKeywords.id,
        keyword: rankTrackingKeywords.keyword,
      })
      .from(rankTrackingKeywords)
      .where(inArray(rankTrackingKeywords.configId, chunk));
    keywords.push(...batch);
  }

  const matchingKeywordIds = keywords
    .filter((k) => k.keyword.trim().toLowerCase() === normalizedKw)
    .map((k) => k.id);
  if (matchingKeywordIds.length === 0) return null;

  const snapshots = await db
    .select({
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
        inArray(rankSnapshots.trackingKeywordId, matchingKeywordIds),
      ),
    )
    .orderBy(desc(rankSnapshots.checkedAt))
    .limit(10);

  const ranked = snapshots.find((s) => s.position !== null);
  if (!ranked || ranked.position === null) return null;

  return {
    position: ranked.position,
    url: ranked.url,
    checkedAt: ranked.checkedAt,
  };
}

async function getLatestBacklinkSnapshot(
  projectId: string,
  targetDomain: string,
): Promise<{
  referringDomains: number | null;
  backlinks: number | null;
  source: string;
} | null> {
  const rows = await db
    .select({
      domain: backlinkSnapshots.domain,
      referringDomains: backlinkSnapshots.referringDomains,
      backlinks: backlinkSnapshots.backlinks,
    })
    .from(backlinkSnapshots)
    .where(eq(backlinkSnapshots.projectId, projectId))
    .orderBy(desc(backlinkSnapshots.capturedAt))
    .limit(20);

  const matched = rows.find((r) => domainsMatch(r.domain, targetDomain));
  if (
    !matched ||
    (matched.referringDomains === null && matched.backlinks === null)
  ) {
    return null;
  }

  return {
    referringDomains: matched.referringDomains,
    backlinks: matched.backlinks,
    source: "Histórico local de backlinks",
  };
}

async function getLatestAuditPagesForDomain(
  projectId: string,
  targetDomain: string,
): Promise<
  Array<{ url: string; title: string | null; metaDescription: string | null }>
> {
  const latestAudits = await db
    .select({
      id: audits.id,
      startUrl: audits.startUrl,
    })
    .from(audits)
    .where(and(eq(audits.projectId, projectId), eq(audits.status, "completed")))
    .orderBy(desc(audits.completedAt))
    .limit(5);

  const matchedAudit = latestAudits.find((a) =>
    domainsMatch(a.startUrl, targetDomain),
  );
  if (!matchedAudit) return [];

  return db
    .select({
      url: auditPages.url,
      title: auditPages.title,
      metaDescription: auditPages.metaDescription,
    })
    .from(auditPages)
    .where(
      and(
        eq(auditPages.auditId, matchedAudit.id),
        eq(auditPages.isIndexable, true),
      ),
    )
    .limit(250);
}

async function getSavedKeywordDifficulty(input: {
  projectId: string;
  keyword: string;
  locationCode: number;
}): Promise<number | null> {
  const rows = await db
    .select({
      keyword: keywordMetrics.keyword,
      locationCode: keywordMetrics.locationCode,
      keywordDifficulty: keywordMetrics.keywordDifficulty,
    })
    .from(keywordMetrics)
    .where(eq(keywordMetrics.projectId, input.projectId))
    .limit(500);

  const normalized = input.keyword.trim().toLowerCase();
  const exactLocation = rows.find(
    (r) =>
      r.keyword.trim().toLowerCase() === normalized &&
      r.locationCode === input.locationCode &&
      r.keywordDifficulty !== null,
  );
  if (exactLocation?.keywordDifficulty != null) {
    return exactLocation.keywordDifficulty;
  }
  const anyLocation = rows.find(
    (r) =>
      r.keyword.trim().toLowerCase() === normalized &&
      r.keywordDifficulty !== null,
  );
  return anyLocation?.keywordDifficulty ?? null;
}

async function getCachedSerpItems(input: {
  organizationId: string;
  projectId: string;
  keyword: string;
  locationCode: number;
  languageCode: string;
  locationName?: string;
}): Promise<PersonalDifficultySerpItem[]> {
  try {
    const cacheKey = await buildCacheKey("serp:analysis", {
      organizationId: input.organizationId,
      projectId: input.projectId,
      keyword: input.keyword.trim().toLowerCase(),
      locationCode: input.locationCode,
      languageCode: input.languageCode,
      locationName: input.locationName,
    });
    const parsed = cachedSerpSchema.safeParse(await getCached(cacheKey));
    return parsed.success ? parsed.data.items : [];
  } catch {
    return [];
  }
}

async function getCachedBacklinksProfile(input: {
  organizationId: string;
  projectId: string;
  domain: string;
  locationCode: number;
  languageCode: string;
}): Promise<{
  referringDomains: number | null;
  backlinks: number | null;
  source: string;
} | null> {
  const normalizedDomain = normalizeDomainInput(input.domain);
  if (!normalizedDomain) return null;

  try {
    const normalizedTarget = normalizeBacklinksTarget(normalizedDomain, {
      scope: "domain",
    });
    const backlinksKey = await buildCacheKey("backlinks:overview:v2", {
      organizationId: input.organizationId,
      target: normalizedTarget.apiTarget,
      scope: normalizedTarget.scope,
      path: normalizedTarget.path,
      includeSubdomains: normalizedTarget.includeSubdomains,
    });
    const backlinksCached = cachedBacklinksSchema.safeParse(
      await getCached(backlinksKey),
    );
    if (backlinksCached.success) {
      const { referringDomains, backlinks } =
        backlinksCached.data.overview.summary;
      if (referringDomains !== null || backlinks !== null) {
        return {
          referringDomains,
          backlinks,
          source: "Perfil de backlinks em cache",
        };
      }
    }
  } catch {
    // Ignore cache read failures and check domain overview cache below.
  }

  try {
    const domainKey = await buildCacheKey("domain:overview", {
      organizationId: input.organizationId,
      projectId: input.projectId,
      domain: normalizedDomain,
      locationCode: input.locationCode,
      languageCode: input.languageCode,
    });
    const domainCached = cachedDomainOverviewSchema.safeParse(
      await getCached(domainKey),
    );
    if (
      domainCached.success &&
      domainCached.data.hasData &&
      (domainCached.data.referringDomains !== null ||
        domainCached.data.backlinks !== null)
    ) {
      return {
        referringDomains: domainCached.data.referringDomains,
        backlinks: domainCached.data.backlinks,
        source: "Visão de domínio em cache",
      };
    }
  } catch {
    // Ignore cache read failures.
  }

  return null;
}

export const PersonalDifficultyRepository = {
  getLatestRankPositionForKeyword,
  getLatestBacklinkSnapshot,
  getLatestAuditPagesForDomain,
  getSavedKeywordDifficulty,
  getCachedSerpItems,
  getCachedBacklinksProfile,
};
