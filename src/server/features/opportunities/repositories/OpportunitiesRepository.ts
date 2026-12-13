import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { DB_BATCH_SIZE } from "@/db/runBatch";
import {
  auditPages,
  audits,
  keywordMetrics,
  rankCheckRuns,
  rankSnapshots,
  rankTrackingConfigs,
  rankTrackingKeywords,
} from "@/db/schema";
import { normalizeQueryText } from "@/shared/cannibalization";
import { domainsMatch } from "@/shared/personalDifficulty";

export type OpportunityAuditPage = {
  url: string;
  title: string | null;
  metaDescription: string | null;
  h1Count: number;
  wordCount: number;
  internalLinkCount: number;
};

export type OpportunityLatestAudit = {
  auditId: string;
  startUrl: string;
  pages: OpportunityAuditPage[];
};

export type LocalKeywordMetric = {
  searchVolume: number | null;
  keywordDifficulty: number | null;
};

export type LocalRankPosition = {
  position: number;
  url: string | null;
  checkedAt: string;
};

export type LocalKeywordSignals = {
  metricsByKey: Map<string, LocalKeywordMetric>;
  rankByKey: Map<string, LocalRankPosition>;
};

async function getLatestAuditPages(
  projectId: string,
  domain: string | null,
): Promise<OpportunityLatestAudit | null> {
  const latestAudits = await db
    .select({
      id: audits.id,
      startUrl: audits.startUrl,
    })
    .from(audits)
    .where(and(eq(audits.projectId, projectId), eq(audits.status, "completed")))
    .orderBy(desc(audits.completedAt))
    .limit(5);

  const matchedAudit = domain
    ? (latestAudits.find((a) => domainsMatch(a.startUrl, domain)) ?? null)
    : (latestAudits[0] ?? null);
  if (!matchedAudit) return null;

  const pages = await db
    .select({
      url: auditPages.url,
      title: auditPages.title,
      metaDescription: auditPages.metaDescription,
      h1Count: auditPages.h1Count,
      wordCount: auditPages.wordCount,
      internalLinkCount: auditPages.internalLinkCount,
    })
    .from(auditPages)
    .where(
      and(
        eq(auditPages.auditId, matchedAudit.id),
        eq(auditPages.isIndexable, true),
      ),
    )
    .limit(500);

  return {
    auditId: matchedAudit.id,
    startUrl: matchedAudit.startUrl,
    pages,
  };
}

async function getLocalKeywordSignals(input: {
  projectId: string;
  domain: string | null;
  locationCode: number;
}): Promise<LocalKeywordSignals> {
  const metricsByKey = new Map<string, LocalKeywordMetric>();
  const rankByKey = new Map<string, LocalRankPosition>();

  const savedMetrics = await db
    .select({
      keyword: keywordMetrics.keyword,
      locationCode: keywordMetrics.locationCode,
      searchVolume: keywordMetrics.searchVolume,
      keywordDifficulty: keywordMetrics.keywordDifficulty,
    })
    .from(keywordMetrics)
    .where(eq(keywordMetrics.projectId, input.projectId))
    .limit(500);

  // Prefer exact market rows first, then fill from any market.
  const orderedMetrics = [
    ...savedMetrics.filter((r) => r.locationCode === input.locationCode),
    ...savedMetrics.filter((r) => r.locationCode !== input.locationCode),
  ];
  for (const row of orderedMetrics) {
    const key = normalizeQueryText(row.keyword);
    if (!key) continue;
    const prev = metricsByKey.get(key);
    if (!prev) {
      metricsByKey.set(key, {
        searchVolume: row.searchVolume,
        keywordDifficulty: row.keywordDifficulty,
      });
    } else {
      metricsByKey.set(key, {
        searchVolume: prev.searchVolume ?? row.searchVolume,
        keywordDifficulty: prev.keywordDifficulty ?? row.keywordDifficulty,
      });
    }
  }

  if (!input.domain) return { metricsByKey, rankByKey };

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
    domainsMatch(c.domain, input.domain),
  );
  if (matchingConfigs.length === 0) return { metricsByKey, rankByKey };

  const preferredConfigs = matchingConfigs.filter(
    (c) => c.locationCode === input.locationCode,
  );
  const configIds = (
    preferredConfigs.length > 0 ? preferredConfigs : matchingConfigs
  ).map((c) => c.id);

  for (let i = 0; i < configIds.length; i += DB_BATCH_SIZE) {
    const chunk = configIds.slice(i, i + DB_BATCH_SIZE);
    const tracked = await db
      .select({
        keyword: rankTrackingKeywords.keyword,
        searchVolume: rankTrackingKeywords.searchVolume,
        keywordDifficulty: rankTrackingKeywords.keywordDifficulty,
      })
      .from(rankTrackingKeywords)
      .where(inArray(rankTrackingKeywords.configId, chunk));

    for (const row of tracked) {
      const key = normalizeQueryText(row.keyword);
      if (!key) continue;
      const prev = metricsByKey.get(key);
      metricsByKey.set(key, {
        searchVolume: prev?.searchVolume ?? row.searchVolume,
        keywordDifficulty: prev?.keywordDifficulty ?? row.keywordDifficulty,
      });
    }

    const snapshots = await db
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
          eq(rankCheckRuns.projectId, input.projectId),
          eq(rankCheckRuns.status, "completed"),
          inArray(rankCheckRuns.configId, chunk),
        ),
      )
      .orderBy(desc(rankSnapshots.checkedAt))
      .limit(500);

    for (const snap of snapshots) {
      if (snap.position === null) continue;
      const key = normalizeQueryText(snap.keyword);
      if (!key || rankByKey.has(key)) continue;
      rankByKey.set(key, {
        position: snap.position,
        url: snap.url,
        checkedAt: snap.checkedAt,
      });
    }
  }

  return { metricsByKey, rankByKey };
}

export const OpportunitiesRepository = {
  getLatestAuditPages,
  getLocalKeywordSignals,
};
