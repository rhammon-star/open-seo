import { beforeEach, describe, expect, it, vi } from "vitest";
import { CannibalizationService } from "@/server/features/cannibalization/services/CannibalizationService";
import { GscNotConnectedError } from "@/server/lib/gscErrors";

vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));

const {
  getActiveConfigsForProject,
  getTrackedKeywordsForConfigs,
  getCompletedSnapshotsForProjectSince,
  getPerformance,
  syncAnalyzedWindow,
} = vi.hoisted(() => ({
  getActiveConfigsForProject: vi.fn(),
  getTrackedKeywordsForConfigs: vi.fn(),
  getCompletedSnapshotsForProjectSince: vi.fn(),
  getPerformance: vi.fn(),
  syncAnalyzedWindow: vi.fn(),
}));

vi.mock(
  "@/server/features/cannibalization/repositories/CannibalizationRepository",
  () => ({
    CannibalizationRepository: {
      getActiveConfigsForProject,
      getTrackedKeywordsForConfigs,
      getCompletedSnapshotsForProjectSince,
    },
  }),
);

vi.mock(
  "@/server/features/cannibalization/services/CannibalizationHistoryService",
  () => ({
    CannibalizationHistoryService: {
      buildLatestRankSignalByKey: () => new Map<string, string>(),
      syncAnalyzedWindow,
    },
  }),
);

vi.mock("@/server/features/gsc/services/GscService", async () => {
  const { GscNotConnectedError: MockNotConnected } =
    await import("@/server/lib/gscErrors");
  return {
    GscService: { getPerformance },
    GscNotConnectedError: MockNotConnected,
    isExpectedGrantFailure: () => false,
  };
});

const CONFIG_ID = "11111111-1111-4111-8111-111111111111";

const baseInput = {
  projectId: "proj-1",
  projectMarket: {
    domain: "jaleca.com.br",
    locationCode: 2076,
    languageCode: "pt",
  },
  device: "all" as const,
  limit: 100,
};

describe("CannibalizationService.getReport", () => {
  beforeEach(() => {
    getActiveConfigsForProject.mockResolvedValue([
      {
        id: CONFIG_ID,
        projectId: "proj-1",
        domain: "jaleca.com.br",
        locationCode: 2076,
        languageCode: "pt",
        locationName: null,
        devices: "both",
      },
    ]);
    getTrackedKeywordsForConfigs.mockResolvedValue([
      { id: "kw-1", configId: CONFIG_ID, keyword: "jaleco feminino" },
    ]);
    getCompletedSnapshotsForProjectSince.mockResolvedValue([]);
    getPerformance.mockResolvedValue({
      siteUrl: "sc-domain:jaleca.com.br",
      connectedBy: "seo@jaleca.com.br",
      request: { startDate: "2026-09-10", endDate: "2026-12-10" },
      rows: [],
    });
    syncAnalyzedWindow.mockResolvedValue(new Map());
  });

  it("queries GSC last_3_months by country and device for the project market", async () => {
    const report = await CannibalizationService.getReport({
      ...baseInput,
      device: "mobile",
    });

    expect(getPerformance).toHaveBeenCalledWith({
      projectId: "proj-1",
      dateRange: "last_3_months",
      type: "web",
      dimensions: ["query", "page", "device"],
      filters: [
        { dimension: "country", operator: "equals", expression: "bra" },
        { dimension: "device", operator: "equals", expression: "MOBILE" },
      ],
      rowLimit: 25000,
    });
    expect(report.gscStatus.connected).toBe(true);
    expect(report.lookbackDays).toBe(90);
  });

  it("rejects configId that does not belong to the authorized project", async () => {
    await expect(
      CannibalizationService.getReport({
        ...baseInput,
        configId: "99999999-9999-4999-8999-999999999999",
      }),
    ).rejects.toThrow("Configuração de rank-tracking não encontrada");
  });

  it("returns hypothesis diagnostics with null GSC metrics when GSC is not connected", async () => {
    getPerformance.mockRejectedValue(new GscNotConnectedError("proj-1"));
    getCompletedSnapshotsForProjectSince.mockResolvedValue([
      {
        configId: CONFIG_ID,
        trackingKeywordId: "kw-1",
        keyword: "jaleco feminino",
        device: "desktop",
        position: 5,
        url: "https://jaleca.com.br/categorias/jaleco-feminino",
        checkedAt: "2026-10-01T10:00:00Z",
      },
      {
        configId: CONFIG_ID,
        trackingKeywordId: "kw-1",
        keyword: "jaleco feminino",
        device: "desktop",
        position: 8,
        url: "https://jaleca.com.br/colecoes/jalecos-femininos",
        checkedAt: "2026-11-01T10:00:00Z",
      },
    ]);

    const report = await CannibalizationService.getReport({
      ...baseInput,
      device: "desktop",
    });

    expect(report.gscStatus).toEqual({
      connected: false,
      reason: "not_connected",
      siteUrl: null,
      range: null,
    });
    expect(report.items[0]?.classification).toBe("probable_conflict");
    expect(report.items[0]?.isHypothesis).toBe(true);
    expect(report.items[0]?.metrics.gscTotalClicks).toBeNull();
    expect(report.items[0]?.metrics.gscTotalImpressions).toBeNull();
  });

  it("forwards custom dateRange (last_28_days) to GSC and sets lookbackDays to 28", async () => {
    const report = await CannibalizationService.getReport({
      ...baseInput,
      dateRange: "last_28_days",
    });

    expect(getPerformance).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "proj-1",
        dateRange: "last_28_days",
      }),
    );
    expect(report.dateRange).toBe("last_28_days");
    expect(report.lookbackDays).toBe(28);
    expect(report.health.available).toBe(false);
    expect(report.health.score).toBeNull();
  });
});
