import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CannibalizationHistoryOverview } from "@/types/schemas/cannibalization";
import type { KeywordGapReport } from "@/types/schemas/keywordGap";

const mocks = vi.hoisted(() => ({
  getGapReport: vi.fn(),
  getHistoryOverview: vi.fn(),
  getLatestAuditPages: vi.fn(),
  getLocalKeywordSignals: vi.fn(),
  getLatestBacklinkSnapshot: vi.fn(),
  getCachedBacklinksProfile: vi.fn(),
  getCachedSerpItems: vi.fn(),
  getGa4Connection: vi.fn(),
  runGa4Report: vi.fn(),
  getGscConnection: vi.fn(),
  getGscPerformance: vi.fn(),
}));

vi.mock("@/server/features/keywordGap/services/KeywordGapService", () => ({
  KeywordGapService: { getGapReport: mocks.getGapReport },
}));

vi.mock(
  "@/server/features/cannibalization/services/CannibalizationHistoryService",
  () => ({
    CannibalizationHistoryService: {
      getHistoryOverview: mocks.getHistoryOverview,
    },
  }),
);

vi.mock(
  "@/server/features/opportunities/repositories/OpportunitiesRepository",
  () => ({
    OpportunitiesRepository: {
      getLatestAuditPages: mocks.getLatestAuditPages,
      getLocalKeywordSignals: mocks.getLocalKeywordSignals,
    },
  }),
);

vi.mock(
  "@/server/features/personalDifficulty/repositories/PersonalDifficultyRepository",
  () => ({
    PersonalDifficultyRepository: {
      getLatestBacklinkSnapshot: mocks.getLatestBacklinkSnapshot,
      getCachedBacklinksProfile: mocks.getCachedBacklinksProfile,
      getCachedSerpItems: mocks.getCachedSerpItems,
    },
  }),
);

vi.mock("@/server/features/ga4/repositories/Ga4ConnectionRepository", () => ({
  Ga4ConnectionRepository: { getByProjectId: mocks.getGa4Connection },
}));

vi.mock("@/server/features/ga4/services/Ga4ReportingService", () => ({
  Ga4ReportingService: { runReport: mocks.runGa4Report },
  resolveGa4DateRange: vi.fn(() => ({
    resolvedDateRange: { startDate: "2026-11-10", endDate: "2026-12-07" },
  })),
}));

vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: {
    getConnection: mocks.getGscConnection,
    getPerformance: mocks.getGscPerformance,
  },
  isExpectedGrantFailure: () => false,
}));

import { OpportunitiesService } from "@/server/features/opportunities/services/OpportunitiesService";

const PROJECT_CONTEXT = {
  userId: "user-1",
  userEmail: "time@jaleca.com.br",
  organizationId: "org-1",
  projectId: "proj-jaleca",
  project: {
    domain: "jaleca.com.br",
    locationCode: 2076,
    languageCode: "pt",
  },
};

function makeGapItem(
  keyword: string,
  targetUrl: string,
  searchVolume: number,
  targetPosition: number,
  keywordDifficulty: number,
) {
  return {
    keyword,
    category: "weak" as const,
    absenceCertainty: null,
    searchVolume,
    cpc: 1.8,
    keywordDifficulty,
    targetPosition,
    targetUrl,
    targetSource: "gsc" as const,
    targetStatus: "ranked" as const,
    bestRivalDomain: "rival1.com.br",
    bestRivalPosition: 1,
    bestRivalUrl: "https://rival1.com.br/ref",
    bestRivalSource: "dataforseo_ranked_keywords" as const,
    positionDelta: targetPosition - 1,
    rivalsRankingCount: 2,
    rivals: [],
  };
}

function makeEmptyHistory(): CannibalizationHistoryOverview {
  return {
    projectId: "proj-jaleca",
    statusCounts: {
      open: 0,
      in_progress: 0,
      monitoring: 0,
      resolved: 0,
      reopened: 0,
      ignored: 0,
    },
    totalCases: 0,
    totalInterventions: 0,
    totalReopenings: 0,
    periodEvolution: [],
    cases: [],
  };
}

beforeEach(() => {
  mocks.getHistoryOverview.mockResolvedValue(makeEmptyHistory());
  mocks.getLatestAuditPages.mockResolvedValue(null);
  mocks.getLocalKeywordSignals.mockResolvedValue({
    metricsByKey: new Map(),
    rankByKey: new Map(),
  });
  mocks.getLatestBacklinkSnapshot.mockResolvedValue(null);
  mocks.getCachedBacklinksProfile.mockResolvedValue(null);
  mocks.getCachedSerpItems.mockResolvedValue([]);
  mocks.getGa4Connection.mockResolvedValue(null);
  mocks.runGa4Report.mockResolvedValue({
    status: "ok",
    request: { currencyCode: "BRL" },
    rows: [],
    reportMetadata: { hasLimitedData: false },
  });
  mocks.getGscConnection.mockResolvedValue(null);
  mocks.getGscPerformance.mockResolvedValue({ rows: [] });
});

describe("OpportunitiesService revenue enrichment", () => {
  it("preserves SEO prioritization when GA4 is not connected or has zero revenue", async () => {
    mocks.getGapReport.mockResolvedValue({
      projectId: "proj-jaleca",
      targetDomain: "jaleca.com.br",
      competitorDomains: [],
      savedCompetitors: [],
      hasMinimumCompetitors: true,
      locationCode: 2076,
      languageCode: "pt",
      device: "all",
      minWeakDelta: 5,
      domainProfiles: [],
      summary: {
        totalKeywords: 2,
        missingCount: 0,
        provenMissingCount: 0,
        incompleteSampleMissingCount: 0,
        weakCount: 2,
        sharedCount: 0,
        exclusiveCount: 0,
      },
      totalMatchingCount: 2,
      items: [
        makeGapItem(
          "jaleco feminino acinturado",
          "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
          3600,
          8,
          25,
        ),
        makeGapItem(
          "scrub masculino cirurgico",
          "https://jaleca.com.br/produtos/scrub-2001",
          900,
          12,
          55,
        ),
      ],
      limitations: [],
    } satisfies KeywordGapReport);

    const noGa4 = await OpportunitiesService.getOpportunities({
      context: PROJECT_CONTEXT,
      limit: 30,
      sortBy: "estimated_revenue",
    });
    expect(noGa4.revenueSummary.status).toBe("ga4_not_connected");
    expect(noGa4.items.every((i) => i.revenue === null)).toBe(true);
    expect(noGa4.items.map((i) => i.keyword)).toEqual([
      "jaleco feminino acinturado",
      "scrub masculino cirurgico",
    ]);

    mocks.getGa4Connection.mockResolvedValue({
      propertyId: "properties/1",
      propertyTimeZone: "America/Sao_Paulo",
      propertyCurrencyCode: "BRL",
    });
    mocks.runGa4Report.mockResolvedValue({
      status: "ok",
      request: { currencyCode: "BRL" },
      rows: [
        {
          hostName: "jaleca.com.br",
          landingPage: "/produtos/jaleco-acinturado-1042",
          sessions: 200,
          transactions: 0,
          purchaseRevenue: 0,
        },
      ],
      reportMetadata: { hasLimitedData: false },
    });

    const noRevenue = await OpportunitiesService.getOpportunities({
      context: PROJECT_CONTEXT,
      limit: 30,
      sortBy: "estimated_revenue",
    });
    expect(noRevenue.revenueSummary.status).toBe("no_revenue_data");
    expect(noRevenue.items.map((i) => i.keyword)).toEqual([
      "jaleco feminino acinturado",
      "scrub masculino cirurgico",
    ]);
  });

  it("crosses GA4 landing pages and GSC queries, sorts by estimated revenue, and deduplicates shared product sales", async () => {
    mocks.getGapReport.mockResolvedValue({
      projectId: "proj-jaleca",
      targetDomain: "jaleca.com.br",
      competitorDomains: [],
      savedCompetitors: [],
      hasMinimumCompetitors: true,
      locationCode: 2076,
      languageCode: "pt",
      device: "all",
      minWeakDelta: 5,
      domainProfiles: [],
      summary: {
        totalKeywords: 3,
        missingCount: 0,
        provenMissingCount: 0,
        incompleteSampleMissingCount: 0,
        weakCount: 3,
        sharedCount: 0,
        exclusiveCount: 0,
      },
      totalMatchingCount: 3,
      items: [
        makeGapItem(
          "jaleco feminino acinturado",
          "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
          3600,
          8,
          25,
        ),
        makeGapItem(
          "kit scrub hospitalar",
          "https://jaleca.com.br/produtos/kit-scrub-2001",
          4800,
          7,
          55,
        ),
        makeGapItem(
          "jaleco acinturado gabardine",
          "https://jaleca.com.br/outlet/jaleco-1042",
          1200,
          9,
          35,
        ),
      ],
      limitations: [],
    } satisfies KeywordGapReport);

    mocks.getGa4Connection.mockResolvedValue({
      propertyId: "properties/1",
      propertyTimeZone: "America/Sao_Paulo",
      propertyCurrencyCode: "BRL",
    });
    mocks.runGa4Report.mockResolvedValue({
      status: "ok",
      request: { currencyCode: "BRL" },
      rows: [
        {
          hostName: "jaleca.com.br",
          landingPage: "/produtos/jaleco-acinturado-1042",
          sessions: 1000,
          transactions: 20,
          purchaseRevenue: 4000,
        },
        {
          hostName: "jaleca.com.br",
          landingPage: "/produtos/kit-scrub-2001",
          sessions: 500,
          transactions: 30,
          purchaseRevenue: 12000,
        },
        {
          hostName: "jaleca.com.br",
          landingPage: "/outlet/jaleco-1042",
          sessions: 400,
          transactions: 10,
          purchaseRevenue: 2000,
        },
      ],
      reportMetadata: { hasLimitedData: false },
    });
    mocks.getGscConnection.mockResolvedValue({
      siteUrl: "https://jaleca.com.br/",
    });
    mocks.getGscPerformance.mockResolvedValue({
      rows: [
        {
          keys: [
            "kit scrub hospitalar",
            "https://jaleca.com.br/produtos/kit-scrub-2001",
          ],
          clicks: 120,
          impressions: 4000,
          ctr: 0.03,
          position: 7.2,
        },
      ],
    });

    const report = await OpportunitiesService.getOpportunities({
      context: PROJECT_CONTEXT,
      limit: 30,
      sortBy: "estimated_revenue",
      startDate: "2026-11-10",
      endDate: "2026-12-07",
    });

    expect(report.sortBy).toBe("estimated_revenue");
    expect(report.revenueSummary.status).toBe("ready");
    expect(report.revenueSummary.currencyCode).toBe("BRL");
    expect(report.revenueSummary.deduplicatedCount).toBe(1);
    expect(report.items[0]?.keyword).toBe("kit scrub hospitalar");
    expect(report.items[0]?.revenue?.observed?.revenue).toBe(12000);
    expect(report.items[0]?.revenue?.estimate?.revenue.base).toBeGreaterThan(
      report.items[1]?.revenue?.estimate?.revenue.base ?? 0,
    );

    const dup = report.items.find(
      (i) => i.keyword === "jaleco acinturado gabardine",
    );
    expect(dup?.revenue?.deduplication?.isDuplicate).toBe(true);
    expect(dup?.revenue?.estimate).toBeNull();
  });
});
