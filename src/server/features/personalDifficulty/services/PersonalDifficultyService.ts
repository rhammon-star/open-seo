import {
  GscNotConnectedError,
  GscService,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import { PersonalDifficultyRepository } from "@/server/features/personalDifficulty/repositories/PersonalDifficultyRepository";
import { calculatePersonalDifficulty } from "@/server/features/personalDifficulty/services/personalDifficultyModel";
import {
  domainsMatch,
  normalizeDomainInput,
  tokenizeTopicText,
} from "@/shared/personalDifficulty";
import type {
  PersonalDifficultyComparison,
  PersonalDifficultyEstimate,
  PersonalDifficultySerpItem,
} from "@/types/schemas/personalDifficulty";

type ProjectScopeContext = {
  organizationId: string;
  projectId: string;
  project: {
    domain: string | null;
    locationCode: number;
    languageCode: string;
  };
};

async function fetchFreeGscSignals(input: {
  projectId: string;
  keyword: string;
}): Promise<{
  queryMatch: {
    position: number;
    clicks: number;
    impressions: number;
  } | null;
  topicalPages: Array<{
    urlOrQuery: string;
    clicks: number;
    impressions: number;
  }>;
}> {
  const queryTokens = tokenizeTopicText(input.keyword);
  const anchorToken = queryTokens[0];

  try {
    const [exactQuery, topicalRows] = await Promise.all([
      GscService.getPerformance({
        projectId: input.projectId,
        dateRange: "last_28_days",
        type: "web",
        dimensions: ["query"],
        filters: [
          {
            dimension: "query",
            operator: "equals",
            expression: input.keyword.trim(),
          },
        ],
        rowLimit: 5,
      }),
      anchorToken
        ? GscService.getPerformance({
            projectId: input.projectId,
            dateRange: "last_3_months",
            type: "web",
            dimensions: ["query", "page"],
            filters: [
              {
                dimension: "query",
                operator: "contains",
                expression: anchorToken,
              },
            ],
            rowLimit: 50,
          })
        : Promise.resolve({ rows: [] }),
    ]);

    const firstRow = exactQuery.rows[0];
    const queryMatch =
      firstRow && firstRow.impressions > 0
        ? {
            position: firstRow.position,
            clicks: firstRow.clicks,
            impressions: firstRow.impressions,
          }
        : null;

    const topicalPages = topicalRows.rows.map((row) => ({
      urlOrQuery: `${row.keys?.[0] ?? ""} ${row.keys?.[1] ?? ""}`.trim(),
      clicks: row.clicks,
      impressions: row.impressions,
    }));

    return { queryMatch, topicalPages };
  } catch (error) {
    if (
      error instanceof GscNotConnectedError ||
      isExpectedGrantFailure(error)
    ) {
      return { queryMatch: null, topicalPages: [] };
    }
    throw error;
  }
}

async function estimateForKeyword(input: {
  context: ProjectScopeContext;
  keyword: string;
  targetDomain?: string;
  locationCode?: number;
  languageCode?: string;
  locationName?: string;
  generalKd?: number | null;
  serpItems?: PersonalDifficultySerpItem[];
}): Promise<PersonalDifficultyEstimate> {
  const { context } = input;
  const locationCode = input.locationCode ?? context.project.locationCode;
  const languageCode = input.languageCode ?? context.project.languageCode;
  const targetDomain = normalizeDomainInput(
    input.targetDomain ?? context.project.domain,
  );

  const [serpItems, resolvedGeneralKd] = await Promise.all([
    input.serpItems && input.serpItems.length > 0
      ? Promise.resolve(input.serpItems)
      : PersonalDifficultyRepository.getCachedSerpItems({
          organizationId: context.organizationId,
          projectId: context.projectId,
          keyword: input.keyword,
          locationCode,
          languageCode,
          locationName: input.locationName,
        }),
    input.generalKd !== undefined
      ? Promise.resolve(input.generalKd)
      : PersonalDifficultyRepository.getSavedKeywordDifficulty({
          projectId: context.projectId,
          keyword: input.keyword,
          locationCode,
        }),
  ]);

  if (!targetDomain) {
    return calculatePersonalDifficulty({
      projectId: context.projectId,
      keyword: input.keyword,
      targetDomain: null,
      generalKd: resolvedGeneralKd,
      serpItems,
      rankTrackingPosition: null,
      gscQueryMatch: null,
      domainBacklinks: null,
      auditPages: [],
      gscTopicalPages: [],
    });
  }

  const isProjectDomain = domainsMatch(targetDomain, context.project.domain);

  const [
    cachedBacklinks,
    snapshotBacklinks,
    rankTrackingPosition,
    auditPages,
    gscSignals,
  ] = await Promise.all([
    PersonalDifficultyRepository.getCachedBacklinksProfile({
      organizationId: context.organizationId,
      projectId: context.projectId,
      domain: targetDomain,
      locationCode,
      languageCode,
    }),
    PersonalDifficultyRepository.getLatestBacklinkSnapshot(
      context.projectId,
      targetDomain,
    ),
    PersonalDifficultyRepository.getLatestRankPositionForKeyword({
      projectId: context.projectId,
      targetDomain,
      keyword: input.keyword,
      locationCode,
    }),
    isProjectDomain
      ? PersonalDifficultyRepository.getLatestAuditPagesForDomain(
          context.projectId,
          targetDomain,
        )
      : Promise.resolve([]),
    isProjectDomain
      ? fetchFreeGscSignals({
          projectId: context.projectId,
          keyword: input.keyword,
        })
      : Promise.resolve({ queryMatch: null, topicalPages: [] }),
  ]);

  return calculatePersonalDifficulty({
    projectId: context.projectId,
    keyword: input.keyword,
    targetDomain,
    generalKd: resolvedGeneralKd,
    serpItems,
    rankTrackingPosition,
    gscQueryMatch: gscSignals.queryMatch,
    domainBacklinks: cachedBacklinks ?? snapshotBacklinks,
    auditPages,
    gscTopicalPages: gscSignals.topicalPages,
  });
}

async function compareDomainsForKeyword(input: {
  context: ProjectScopeContext;
  keyword: string;
  primaryDomain?: string;
  comparisonDomain: string;
  locationCode?: number;
  languageCode?: string;
  locationName?: string;
  generalKd?: number | null;
  serpItems?: PersonalDifficultySerpItem[];
}): Promise<PersonalDifficultyComparison> {
  const [primary, comparison] = await Promise.all([
    estimateForKeyword({
      context: input.context,
      keyword: input.keyword,
      targetDomain: input.primaryDomain,
      locationCode: input.locationCode,
      languageCode: input.languageCode,
      locationName: input.locationName,
      generalKd: input.generalKd,
      serpItems: input.serpItems,
    }),
    estimateForKeyword({
      context: input.context,
      keyword: input.keyword,
      targetDomain: input.comparisonDomain,
      locationCode: input.locationCode,
      languageCode: input.languageCode,
      locationName: input.locationName,
      generalKd: input.generalKd,
      serpItems: input.serpItems,
    }),
  ]);

  const delta =
    primary.personalizedDifficulty !== null &&
    comparison.personalizedDifficulty !== null
      ? primary.personalizedDifficulty - comparison.personalizedDifficulty
      : null;

  return {
    projectId: input.context.projectId,
    keyword: input.keyword,
    generalKd: primary.generalKd ?? comparison.generalKd,
    primary,
    comparison,
    delta,
  };
}

export const PersonalDifficultyService = {
  estimateForKeyword,
  compareDomainsForKeyword,
};
