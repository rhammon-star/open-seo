import type { BillingCustomerContext } from "@/server/billing/subscription";
import { CannibalizationHistoryService } from "@/server/features/cannibalization/services/CannibalizationHistoryService";
import { KeywordGapService } from "@/server/features/keywordGap/services/KeywordGapService";
import { buildRecommendations } from "@/server/features/onPage/services/onPageModel";
import {
  OpportunitiesRepository,
  type OpportunityAuditPage,
} from "@/server/features/opportunities/repositories/OpportunitiesRepository";
import {
  buildCandidates,
  normalizeUrlForMatch,
  scoreOpportunity,
  sortOpportunities,
} from "@/server/features/opportunities/services/opportunityModel";
import { enrichOpportunitiesWithRevenue } from "@/server/features/opportunities/services/opportunityRevenue";
import { PersonalDifficultyRepository } from "@/server/features/personalDifficulty/repositories/PersonalDifficultyRepository";
import { calculatePersonalDifficulty } from "@/server/features/personalDifficulty/services/personalDifficultyModel";
import { resolveLabsMarket } from "@/shared/keyword-locations";
import { ON_PAGE_SIGNAL_LABELS } from "@/shared/onPage";
import { sortOpportunityItems } from "@/shared/opportunities";
import { normalizeDomainInput } from "@/shared/personalDifficulty";
import type {
  OpportunityAction,
  OpportunityReport,
  OpportunitySortBy,
} from "@/types/schemas/opportunities";

const MAX_CANDIDATES_PER_SOURCE = 100;
const MAX_ENRICHED_CANDIDATES = 30;
const ENRICH_BATCH_SIZE = 10;

type OpportunitiesContext = BillingCustomerContext & {
  projectId: string;
  project: {
    domain: string | null;
    locationCode: number;
    languageCode: string;
  };
};

async function getOpportunities(input: {
  context: OpportunitiesContext;
  limit: number;
  sortBy?: OpportunitySortBy;
  startDate?: string;
  endDate?: string;
}): Promise<OpportunityReport> {
  const { context } = input;
  const sortBy = input.sortBy ?? "seo_priority";
  const { locationCode, languageCode } = resolveLabsMarket({}, context.project);
  const targetDomain = normalizeDomainInput(context.project.domain);

  // Zero paid DataForSEO calls: all sources read DB, local cache, or free GSC.
  const [gapReport, cannibalization, latestAudit, localSignals, ownBacklinks] =
    await Promise.all([
      KeywordGapService.getGapReport({
        context,
        device: "all",
        gapFilter: "all",
        minWeakDelta: 5,
        allowDataforseoFetch: false,
        limit: MAX_CANDIDATES_PER_SOURCE,
      }),
      CannibalizationHistoryService.getHistoryOverview({
        projectId: context.projectId,
        limit: MAX_CANDIDATES_PER_SOURCE,
      }),
      OpportunitiesRepository.getLatestAuditPages(
        context.projectId,
        targetDomain,
      ),
      OpportunitiesRepository.getLocalKeywordSignals({
        projectId: context.projectId,
        domain: targetDomain,
        locationCode,
      }),
      targetDomain
        ? PersonalDifficultyRepository.getLatestBacklinkSnapshot(
            context.projectId,
            targetDomain,
          ).then(
            (snap) =>
              snap ??
              PersonalDifficultyRepository.getCachedBacklinksProfile({
                organizationId: context.organizationId,
                projectId: context.projectId,
                domain: targetDomain,
                locationCode,
                languageCode,
              }),
          )
        : Promise.resolve(null),
    ]);

  const auditPages = latestAudit?.pages ?? [];
  const auditPageByNormUrl = new Map<string, OpportunityAuditPage>();
  for (const page of auditPages) {
    const norm = normalizeUrlForMatch(page.url);
    if (norm && !auditPageByNormUrl.has(norm)) {
      auditPageByNormUrl.set(norm, page);
    }
  }

  const candidates = buildCandidates({
    gapRows: gapReport.items,
    cases: cannibalization.cases,
    auditPages,
    localMetrics: localSignals.metricsByKey,
    localRanks: localSignals.rankByKey,
  });

  // Pre-order by base score so SERP cache lookups focus on top candidates.
  const baseRanked = sortOpportunities(
    candidates.map((c) => scoreOpportunity(c)),
  );
  const candidateByKey = new Map(candidates.map((c) => [c.key, c]));
  const enrichLimit = Math.min(
    baseRanked.length,
    Math.max(input.limit, MAX_ENRICHED_CANDIDATES),
  );
  const keysToEnrich = new Set(
    baseRanked.slice(0, enrichLimit).map((item) => item.key),
  );

  const serpByKey = new Map<
    string,
    Awaited<ReturnType<typeof PersonalDifficultyRepository.getCachedSerpItems>>
  >();
  const enrichList = [...keysToEnrich]
    .map((key) => candidateByKey.get(key))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  for (let i = 0; i < enrichList.length; i += ENRICH_BATCH_SIZE) {
    const batch = enrichList.slice(i, i + ENRICH_BATCH_SIZE);
    const results = await Promise.all(
      batch.map((c) =>
        PersonalDifficultyRepository.getCachedSerpItems({
          organizationId: context.organizationId,
          projectId: context.projectId,
          keyword: c.keyword,
          locationCode,
          languageCode,
        }),
      ),
    );
    batch.forEach((c, idx) => {
      serpByKey.set(c.key, results[idx] ?? []);
    });
  }

  const auditDomain = targetDomain ?? latestAudit?.startUrl ?? null;
  let cachedSerpHits = 0;

  const scoredItems = candidates.map((candidate) => {
    const serpItems = serpByKey.get(candidate.key) ?? [];
    if (serpItems.length > 0) cachedSerpHits += 1;

    const localRank = localSignals.rankByKey.get(candidate.key) ?? null;
    const rankTrackingPosition =
      localRank ??
      (candidate.targetPosition !== null
        ? {
            position: candidate.targetPosition,
            url: candidate.action === "create" ? null : candidate.suggestedUrl,
            checkedAt: "",
          }
        : null);

    const personalDifficulty = keysToEnrich.has(candidate.key)
      ? calculatePersonalDifficulty({
          projectId: context.projectId,
          keyword: candidate.keyword,
          targetDomain,
          generalKd: candidate.generalKd,
          serpItems,
          rankTrackingPosition,
          gscQueryMatch: null,
          domainBacklinks: ownBacklinks,
          auditPages,
          gscTopicalPages: [],
        })
      : null;

    let auditGaps: string[] = [];
    if (candidate.action !== "create" && candidate.suggestedUrl) {
      const matchedPage = auditPageByNormUrl.get(
        normalizeUrlForMatch(candidate.suggestedUrl) ?? "",
      );
      if (matchedPage) {
        auditGaps = buildRecommendations({
          keyword: candidate.keyword,
          targetDomain: auditDomain,
          page: matchedPage,
          serpItems,
          ownBacklinks,
        })
          .filter((rec) => rec.status === "gap")
          .map((rec) => `${ON_PAGE_SIGNAL_LABELS[rec.signal]}: ${rec.action}`);
      }
    }

    return scoreOpportunity(candidate, {
      personalDifficulty,
      auditGaps,
      serpItems,
      targetDomain: auditDomain,
    });
  });

  const revenueEnriched = await enrichOpportunitiesWithRevenue({
    projectId: context.projectId,
    items: scoredItems,
    startDate: input.startDate,
    endDate: input.endDate,
  });

  const sorted = sortOpportunityItems(revenueEnriched.items, sortBy);
  const items = sorted.slice(0, input.limit);

  const counts: Record<OpportunityAction, number> = {
    create: 0,
    improve: 0,
    consolidate: 0,
  };
  for (const item of items) {
    counts[item.action] += 1;
  }

  const limitations: string[] = [
    ...gapReport.limitations,
    ...revenueEnriched.limitations,
  ];
  if (!latestAudit) {
    limitations.push(
      "Nenhuma auditoria concluída encontrada; sinais on-page e detecção de página existente por title não foram aplicados.",
    );
  }
  if (candidates.length > 0 && cachedSerpHits === 0) {
    limitations.push(
      "Nenhuma SERP em cache para os termos priorizados; dificuldade pessoal e comparação de title com o top 10 ficam parciais (nenhuma chamada paga ao DataForSEO foi feita).",
    );
  }

  return {
    projectId: context.projectId,
    sortBy,
    counts,
    items,
    revenueSummary: revenueEnriched.revenueSummary,
    limitations: [...new Set(limitations)],
  };
}

export const OpportunitiesService = {
  getOpportunities,
};
