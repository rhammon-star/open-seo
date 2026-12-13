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

function makeGapReport(
  overrides: Partial<KeywordGapReport> = {},
): KeywordGapReport {
  return {
    projectId: "proj-jaleca",
    targetDomain: "jaleca.com.br",
    competitorDomains: ["rival1.com.br", "rival2.com.br"],
    savedCompetitors: [],
    hasMinimumCompetitors: true,
    locationCode: 2076,
    languageCode: "pt",
    device: "all",
    minWeakDelta: 5,
    domainProfiles: [],
    summary: {
      totalKeywords: 2,
      missingCount: 1,
      provenMissingCount: 1,
      incompleteSampleMissingCount: 0,
      weakCount: 1,
      sharedCount: 0,
      exclusiveCount: 0,
    },
    totalMatchingCount: 2,
    items: [
      {
        keyword: "jaleco feminino acinturado",
        category: "weak",
        absenceCertainty: null,
        searchVolume: 3600,
        cpc: 1.8,
        keywordDifficulty: 30,
        targetPosition: 8,
        targetUrl: "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
        targetSource: "gsc",
        targetStatus: "ranked",
        bestRivalDomain: "rival1.com.br",
        bestRivalPosition: 1,
        bestRivalUrl: "https://rival1.com.br/jaleco-feminino-acinturado",
        bestRivalSource: "dataforseo_ranked_keywords",
        positionDelta: 7,
        rivalsRankingCount: 2,
        rivals: [],
      },
      {
        keyword: "scrub masculino cirurgico",
        category: "missing",
        absenceCertainty: "proven_absent",
        searchVolume: 1900,
        cpc: 1.2,
        keywordDifficulty: 24,
        targetPosition: null,
        targetUrl: null,
        targetSource: null,
        targetStatus: "proven_absent",
        bestRivalDomain: "rival2.com.br",
        bestRivalPosition: 2,
        bestRivalUrl: "https://rival2.com.br/scrub-masculino",
        bestRivalSource: "dataforseo_ranked_keywords",
        positionDelta: null,
        rivalsRankingCount: 2,
        rivals: [],
      },
    ],
    limitations: [],
    ...overrides,
  };
}

function makeHistoryOverview(
  overrides: Partial<CannibalizationHistoryOverview> = {},
): CannibalizationHistoryOverview {
  return {
    projectId: "proj-jaleca",
    statusCounts: {
      open: 1,
      in_progress: 0,
      monitoring: 0,
      resolved: 0,
      reopened: 0,
      ignored: 0,
    },
    totalCases: 1,
    totalInterventions: 0,
    totalReopenings: 0,
    periodEvolution: [],
    cases: [
      {
        id: "case-1",
        query: "jaleco feminino acinturado",
        market: {
          configId: "cfg-1",
          domain: "jaleca.com.br",
          locationCode: 2076,
          locationName: "Brazil",
          languageCode: "pt",
          countryCodeAlpha3: "bra",
          devices: "both",
        },
        device: "mobile",
        status: "open",
        latestClassification: "probable_conflict",
        latestSeverity: "high",
        latestConfidenceScore: 88,
        latestIsHypothesis: false,
        primaryUrl: "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
        responsible: null,
        suggestedAction: null,
        latestHumanDecision: null,
        lastReviewedAt: null,
        resolvedAt: null,
        lastReopenedAt: null,
        reopenedCount: 0,
        firstDetectedAt: "2026-11-01T00:00:00.000Z",
        lastEvaluatedAt: "2026-12-01T00:00:00.000Z",
        urlCount: 2,
        urls: [
          "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
          "https://jaleca.com.br/colecao/jaleco-acinturado",
        ],
        snapshotsCount: 2,
        interventionsCount: 0,
        previousClassification: null,
        trend: "new",
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  mocks.getGapReport.mockResolvedValue(makeGapReport());
  mocks.getHistoryOverview.mockResolvedValue(makeHistoryOverview());
  mocks.getLatestAuditPages.mockResolvedValue({
    auditId: "audit-1",
    startUrl: "https://jaleca.com.br",
    pages: [
      {
        url: "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
        title: "Jaleco Feminino | Jaleca",
        metaDescription: "Jalecos profissionais",
        h1Count: 0,
        wordCount: 140,
        internalLinkCount: 1,
      },
    ],
  });
  mocks.getLocalKeywordSignals.mockResolvedValue({
    metricsByKey: new Map(),
    rankByKey: new Map(),
  });
  mocks.getLatestBacklinkSnapshot.mockResolvedValue({
    referringDomains: 45,
    backlinks: 210,
    source: "Histórico local de backlinks",
  });
  mocks.getCachedBacklinksProfile.mockResolvedValue(null);
  mocks.getGa4Connection.mockResolvedValue(null);
  mocks.runGa4Report.mockResolvedValue({
    status: "ok",
    request: { currencyCode: "BRL" },
    rows: [],
    reportMetadata: { hasLimitedData: false },
  });
  mocks.getGscConnection.mockResolvedValue(null);
  mocks.getGscPerformance.mockResolvedValue({ rows: [] });
  mocks.getCachedSerpItems.mockResolvedValue([
    {
      rank: 1,
      title: "Jaleco Feminino Acinturado em Gabardine",
      url: "https://rival1.com.br/jaleco-feminino-acinturado",
      domain: "rival1.com.br",
      description: "",
      referringDomains: 30,
      backlinks: 100,
    },
    {
      rank: 2,
      title: "Jaleco Feminino Acinturado Branco",
      url: "https://rival2.com.br/jaleco-acinturado",
      domain: "rival2.com.br",
      description: "",
      referringDomains: 40,
      backlinks: 120,
    },
  ]);
});

describe("OpportunitiesService.getOpportunities", () => {
  it("merges 017, 020, 021, and 024 signals with zero paid DataForSEO calls and no duplicate opportunities", async () => {
    const report = await OpportunitiesService.getOpportunities({
      context: PROJECT_CONTEXT,
      limit: 30,
    });

    expect(mocks.getGapReport).toHaveBeenCalledWith(
      expect.objectContaining({
        allowDataforseoFetch: false,
      }),
    );

    expect(report.projectId).toBe("proj-jaleca");
    expect(report.items).toHaveLength(2);
    expect(report.counts).toEqual({ create: 1, improve: 0, consolidate: 1 });

    const top = report.items[0];
    expect(top.keyword).toBe("jaleco feminino acinturado");
    expect(top.action).toBe("consolidate");
    expect(top.product).toEqual({ id: "1042", source: "slug_id" });
    expect(top.competitor?.domain).toBe("rival1.com.br");
    expect(top.conflictUrls).toEqual([
      "https://jaleca.com.br/colecao/jaleco-acinturado",
    ]);
    expect(top.auditGaps.length).toBeGreaterThan(0);
    expect(top.sources).toEqual([
      "keyword_gap",
      "cannibalization",
      "personal_difficulty",
      "on_page",
    ]);
    expect(top.factors.every((f) => f.score !== null)).toBe(true);

    const second = report.items[1];
    expect(second.keyword).toBe("scrub masculino cirurgico");
    expect(second.action).toBe("create");
    expect(second.suggestedUrl).toBe("/scrub-masculino-cirurgico");
    expect(second.product).toBeNull();
  });

  it("reports transparent limitations when audit and cached SERPs are missing", async () => {
    mocks.getLatestAuditPages.mockResolvedValue(null);
    mocks.getCachedSerpItems.mockResolvedValue([]);
    mocks.getGapReport.mockResolvedValue(
      makeGapReport({
        limitations: [
          "Cadastre ao menos 2 concorrentes para comparar lacunas.",
        ],
      }),
    );

    const report = await OpportunitiesService.getOpportunities({
      context: PROJECT_CONTEXT,
      limit: 30,
    });

    expect(report.limitations).toEqual(
      expect.arrayContaining([
        "Cadastre ao menos 2 concorrentes para comparar lacunas.",
        expect.stringContaining("Google Analytics (GA4) não conectado"),
        expect.stringContaining("Nenhuma auditoria concluída"),
        expect.stringContaining("nenhuma chamada paga ao DataForSEO"),
      ]),
    );
  });
});
