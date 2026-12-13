import { waitUntil } from "cloudflare:workers";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import {
  GscNotConnectedError,
  GscService,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import type { GscPerformanceFilter } from "@/server/features/gsc/searchAnalytics";
import { mapKeywordItem } from "@/server/features/domain/services/domainKeywordMapper";
import { KeywordGapRepository } from "@/server/features/keywordGap/repositories/KeywordGapRepository";
import {
  analyzeKeywordGap,
  type DomainKeywordDataset,
  type DomainKeywordEntry,
} from "@/server/features/keywordGap/services/keywordGapAnalysis";
import { createDataforseoClient } from "@/server/lib/dataforseo";
import { getGscCountryCode } from "@/shared/cannibalization";
import { resolveLabsMarket } from "@/shared/keyword-locations";
import { normalizeGapDomain } from "@/shared/keywordGap";
import type {
  KeywordGapDevice,
  KeywordGapFilter,
  KeywordGapReport,
  KeywordGapSampleStatus,
} from "@/types/schemas/keywordGap";

const DATAFORSEO_GAP_FETCH_LIMIT = 250;

type ProjectScopeContext = BillingCustomerContext & {
  projectId: string;
  project: {
    domain: string | null;
    locationCode: number;
    languageCode: string;
  };
};

async function fetchFreeGscDomainKeywords(input: {
  projectId: string;
  locationCode: number;
  device: KeywordGapDevice;
}): Promise<DomainKeywordEntry[]> {
  const countryAlpha3 = getGscCountryCode(input.locationCode);
  const filters: GscPerformanceFilter[] = [];
  if (countryAlpha3) {
    filters.push({
      dimension: "country",
      operator: "equals",
      expression: countryAlpha3,
    });
  }
  if (input.device !== "all") {
    filters.push({
      dimension: "device",
      operator: "equals",
      expression: input.device.toUpperCase(),
    });
  }

  try {
    const result = await GscService.getPerformance({
      projectId: input.projectId,
      dateRange: "last_28_days",
      type: "web",
      dimensions: ["query", "page"],
      filters,
      rowLimit: 500,
    });

    const bestByQuery = new Map<string, DomainKeywordEntry>();
    for (const row of result.rows) {
      const query = row.keys?.[0]?.trim();
      const page = row.keys?.[1]?.trim() ?? null;
      if (!query || row.impressions <= 0) continue;

      const key = query.toLowerCase();
      const prev = bestByQuery.get(key);
      if (!prev || prev.position === null || row.position < prev.position) {
        bestByQuery.set(key, {
          keyword: query,
          position: Math.round(row.position),
          url: page,
          searchVolume: null,
          cpc: null,
          keywordDifficulty: null,
          source: "gsc",
        });
      }
    }
    return [...bestByQuery.values()];
  } catch (error) {
    if (
      error instanceof GscNotConnectedError ||
      isExpectedGrantFailure(error)
    ) {
      return [];
    }
    throw error;
  }
}

async function resolveDomainDataset(input: {
  context: ProjectScopeContext;
  domain: string;
  isTarget: boolean;
  locationCode: number;
  languageCode: string;
  device: KeywordGapDevice;
  allowDataforseoFetch: boolean;
}): Promise<DomainKeywordDataset> {
  const { context } = input;
  const isProjectDomain =
    input.isTarget &&
    normalizeGapDomain(context.project.domain) === input.domain;

  const [cachedRanked, rankEntries, gscEntries] = await Promise.all([
    KeywordGapRepository.getCachedRankedKeywords({
      organizationId: context.organizationId,
      projectId: context.projectId,
      domain: input.domain,
      locationCode: input.locationCode,
      languageCode: input.languageCode,
    }),
    KeywordGapRepository.getRankTrackingKeywordsForDomain({
      projectId: context.projectId,
      domain: input.domain,
      locationCode: input.locationCode,
      languageCode: input.languageCode,
      device: input.device,
    }),
    isProjectDomain
      ? fetchFreeGscDomainKeywords({
          projectId: context.projectId,
          locationCode: input.locationCode,
          device: input.device,
        })
      : Promise.resolve([]),
  ]);

  let rankedData = cachedRanked;
  if (!rankedData && input.allowDataforseoFetch) {
    const response = await createDataforseoClient(
      context,
    ).domain.rankedKeywords({
      target: input.domain,
      locationCode: input.locationCode,
      languageCode: input.languageCode,
      limit: DATAFORSEO_GAP_FETCH_LIMIT,
      orderBy: ["keyword_data.keyword_info.search_volume,desc"],
    });

    const mapped = response.items
      .map((item) => mapKeywordItem(item))
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .map((item) => ({
        keyword: item.keyword,
        position: item.position,
        url: item.url,
        searchVolume: item.searchVolume,
        cpc: item.cpc,
        keywordDifficulty: item.keywordDifficulty,
      }));

    const totalCount = response.totalCount;
    const sampleStatus: KeywordGapSampleStatus =
      totalCount !== null && mapped.length >= totalCount
        ? "complete"
        : "partial";

    waitUntil(
      KeywordGapRepository.saveCachedRankedKeywords({
        organizationId: context.organizationId,
        projectId: context.projectId,
        domain: input.domain,
        locationCode: input.locationCode,
        languageCode: input.languageCode,
        payload: {
          domain: input.domain,
          totalCount,
          keywords: mapped,
        },
      }).catch((error) => {
        console.error("keyword-gap.cache-write failed:", error);
      }),
    );

    rankedData = {
      entries: mapped.map((k) => ({
        ...k,
        source: "dataforseo_ranked_keywords",
      })),
      totalCount,
      sampleStatus,
    };
  }

  const combinedKeywords: DomainKeywordEntry[] = [
    ...(rankedData?.entries ?? []),
    ...rankEntries,
    ...gscEntries,
  ];

  let sampleStatus: KeywordGapSampleStatus = "none";
  if (rankedData) {
    sampleStatus = rankedData.sampleStatus;
  } else if (combinedKeywords.length > 0) {
    sampleStatus = "partial";
  }

  return {
    domain: input.domain,
    isTarget: input.isTarget,
    sampleStatus,
    totalAvailableCount: rankedData?.totalCount ?? null,
    keywords: combinedKeywords,
  };
}

async function getGapReport(input: {
  context: ProjectScopeContext;
  targetDomain?: string;
  competitorDomains?: string[];
  locationCode?: number;
  languageCode?: string;
  device: KeywordGapDevice;
  gapFilter: KeywordGapFilter;
  minWeakDelta: number;
  queryFilter?: string;
  allowDataforseoFetch: boolean;
  limit: number;
}): Promise<KeywordGapReport> {
  const { context } = input;
  const { locationCode, languageCode } = resolveLabsMarket(
    {
      locationCode: input.locationCode,
      languageCode: input.languageCode,
    },
    context.project,
  );

  const savedCompetitors = await KeywordGapRepository.getProjectCompetitors(
    context.projectId,
  );
  const targetDomain = normalizeGapDomain(
    input.targetDomain ?? context.project.domain,
  );

  const rawRivals =
    input.competitorDomains && input.competitorDomains.length > 0
      ? input.competitorDomains
      : savedCompetitors.map((c) => c.domain);

  const competitorDomains = [
    ...new Set(
      rawRivals
        .map((d) => normalizeGapDomain(d))
        .filter((d): d is string => Boolean(d) && d !== targetDomain),
    ),
  ].slice(0, 5);

  if (!targetDomain || competitorDomains.length < 2) {
    return analyzeKeywordGap({
      projectId: context.projectId,
      targetDomain,
      competitorDomains,
      savedCompetitors,
      locationCode,
      languageCode,
      device: input.device,
      minWeakDelta: input.minWeakDelta,
      gapFilter: input.gapFilter,
      queryFilter: input.queryFilter,
      limit: input.limit,
      datasets: [],
    });
  }

  const datasets = await Promise.all([
    resolveDomainDataset({
      context,
      domain: targetDomain,
      isTarget: true,
      locationCode,
      languageCode,
      device: input.device,
      allowDataforseoFetch: input.allowDataforseoFetch,
    }),
    ...competitorDomains.map((domain) =>
      resolveDomainDataset({
        context,
        domain,
        isTarget: false,
        locationCode,
        languageCode,
        device: input.device,
        allowDataforseoFetch: input.allowDataforseoFetch,
      }),
    ),
  ]);

  return analyzeKeywordGap({
    projectId: context.projectId,
    targetDomain,
    competitorDomains,
    savedCompetitors,
    locationCode,
    languageCode,
    device: input.device,
    minWeakDelta: input.minWeakDelta,
    gapFilter: input.gapFilter,
    queryFilter: input.queryFilter,
    limit: input.limit,
    datasets,
  });
}

export const KeywordGapService = {
  getGapReport,
};
