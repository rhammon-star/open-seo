import { describe, expect, it } from "vitest";
import { analyzeCannibalization } from "@/server/features/cannibalization/services/CannibalizationAnalysis";
import type {
  CannibalizationConfigRow,
  CannibalizationRankSnapshotRow,
  CannibalizationTrackedKeywordRow,
} from "@/server/features/cannibalization/repositories/CannibalizationRepository";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";

const BRAZIL_CONFIG: CannibalizationConfigRow = {
  id: "11111111-1111-4111-8111-111111111111",
  projectId: "proj-jaleca",
  domain: "jaleca.com.br",
  locationCode: 2076,
  languageCode: "pt",
  locationName: null,
  devices: "both",
};

const FALLBACK_MARKET = {
  domain: "jaleca.com.br",
  locationCode: 2076,
  languageCode: "pt",
};

const CONNECTED_GSC = {
  connected: true,
  reason: "connected" as const,
  siteUrl: "sc-domain:jaleca.com.br",
  range: { startDate: "2026-09-10", endDate: "2026-12-10" },
};

const DISCONNECTED_GSC = {
  connected: false,
  reason: "not_connected" as const,
  siteUrl: null,
  range: null,
};

const kw = (
  keyword: string,
  configId = BRAZIL_CONFIG.id,
): CannibalizationTrackedKeywordRow => ({
  id: `kw-${keyword}`,
  configId,
  keyword,
});

const snap = (
  keyword: string,
  device: "desktop" | "mobile",
  url: string,
  checkedAt: string,
  opts: { position?: number; configId?: string } = {},
): CannibalizationRankSnapshotRow => ({
  configId: opts.configId ?? BRAZIL_CONFIG.id,
  trackingKeywordId: `kw-${keyword}`,
  keyword,
  device,
  position: opts.position ?? 5,
  url,
  checkedAt,
});

const gsc = (
  query: string,
  page: string,
  device: "DESKTOP" | "MOBILE",
  impressions: number,
  clicks: number,
): GscSearchAnalyticsRow => ({
  keys: [query, page, device],
  clicks,
  impressions,
  ctr: impressions > 0 ? clicks / impressions : 0,
  position: 6.0,
});

describe("analyzeCannibalization — health score, distinct counts, coverage, and filters", () => {
  it("counts distinct affected queries/URLs, computes proposed health formula and coverage on Jaleca scenario", () => {
    const catFem1 = "https://jaleca.com.br/categorias/jalecos-femininos";
    const catFem2 = "https://jaleca.com.br/colecoes/jaleco-feminino-acinturado";
    const dup1 = "https://jaleca.com.br/jaleco-cirurgico";
    const dup2 = "https://jaleca.com.br/jaleco-cirurgico/";
    const varMain = "https://jaleca.com.br/jaleco-masculino";
    const varColor = "https://jaleca.com.br/jaleco-masculino-branco";
    const healthyOne = "https://jaleca.com.br/jaleco-bordado";

    const report = analyzeCannibalization({
      projectId: "proj-jaleca",
      dateRange: "last_28_days",
      configs: [BRAZIL_CONFIG],
      trackedKeywords: [
        kw("jaleco feminino"),
        kw("jaleco masculino"),
        kw("jaleco bordado"),
        kw("jaleco sem coleta"),
      ],
      rankSnapshots: [
        snap("jaleco feminino", "desktop", catFem1, "2026-11-01T10:00:00Z", {
          position: 6,
        }),
        snap("jaleco feminino", "desktop", catFem2, "2026-11-10T10:00:00Z", {
          position: 8,
        }),
        snap("jaleco feminino", "mobile", catFem1, "2026-11-01T10:00:00Z", {
          position: 5,
        }),
        snap("jaleco feminino", "mobile", catFem2, "2026-11-10T10:00:00Z", {
          position: 7,
        }),
        snap("jaleco bordado", "desktop", healthyOne, "2026-11-10T10:00:00Z", {
          position: 4,
        }),
      ],
      gscRowsByCountry: new Map([
        [
          "bra",
          [
            gsc("jaleco feminino", catFem1, "DESKTOP", 600, 40),
            gsc("jaleco feminino", catFem2, "DESKTOP", 400, 20),
            gsc("jaleco feminino", catFem1, "MOBILE", 500, 30),
            gsc("jaleco feminino", catFem2, "MOBILE", 300, 15),
            gsc("jaleco cirurgico", dup1, "DESKTOP", 400, 20),
            gsc("jaleco cirurgico", dup2, "DESKTOP", 250, 10),
            gsc("jaleco masculino", varMain, "DESKTOP", 700, 50),
            gsc("jaleco masculino", varColor, "DESKTOP", 150, 10),
            gsc("jaleco bordado", healthyOne, "DESKTOP", 300, 20),
            gsc(
              "jaleco infantil",
              "https://jaleca.com.br/infantil",
              "DESKTOP",
              200,
              10,
            ),
          ],
        ],
      ]),
      gscStatus: CONNECTED_GSC,
      fallbackProjectMarket: FALLBACK_MARKET,
      filters: { device: "all", limit: 100 },
    });

    expect(report.dateRange).toBe("last_28_days");
    expect(report.lookbackDays).toBe(28);

    expect(report.health.available).toBe(true);
    expect(report.health.evaluableQueriesCount).toBe(5);
    expect(report.health.probableConflictQueriesCount).toBe(1);
    expect(report.health.duplicationQueriesCount).toBe(1);
    expect(report.health.legitimateVariantQueriesCount).toBe(1);
    expect(report.health.inconclusiveQueriesCount).toBe(2);
    expect(report.health.score).toBe(80);
    expect(report.health.status).toBe("warning");
    expect(report.health.formula).toBe(
      "100 × (1 − consultas em provável conflito / consultas avaliáveis)",
    );
    expect(report.health.substitutedFormula).toBe("100 × (1 − 1 / 5) = 80");

    expect(report.health.affectedQueriesCount).toBe(2);
    expect(report.health.affectedUrlsCount).toBe(4);
    expect(report.health.probableConflictUrlsCount).toBe(2);

    expect(report.coverage.totalAnalyzedQueriesCount).toBe(6);
    expect(report.coverage.evaluableQueriesCount).toBe(5);
    expect(report.coverage.gscQueriesCount).toBe(5);
    expect(report.coverage.gscMultiUrlQueriesCount).toBe(3);
    expect(report.coverage.trackedKeywordsCount).toBe(4);
    expect(report.coverage.bothSourcesQueriesCount).toBe(2);
    expect(report.coverage.gscOnlyQueriesCount).toBe(3);
    expect(report.coverage.rankOnlyQueriesCount).toBe(0);
    expect(report.coverage.coverageRatio).toBeCloseTo(5 / 6);
  });

  it("uses Search Console single-page queries for health without a rank tracker", () => {
    const report = analyzeCannibalization({
      projectId: "proj-jaleca",
      configs: [],
      trackedKeywords: [],
      rankSnapshots: [],
      gscRowsByCountry: new Map([
        [
          "bra",
          [
            gsc(
              "jaleco bordado",
              "https://jaleca.com.br/bordado",
              "DESKTOP",
              300,
              20,
            ),
          ],
        ],
      ]),
      gscStatus: CONNECTED_GSC,
      fallbackProjectMarket: FALLBACK_MARKET,
      filters: { device: "all", limit: 100 },
    });

    expect(report.health.evaluableQueriesCount).toBe(1);
    expect(report.health.score).toBe(100);
    expect(report.items).toEqual([]);
  });

  it("reports health as unavailable when there is no evaluable sample", () => {
    const report = analyzeCannibalization({
      projectId: "proj-jaleca",
      configs: [BRAZIL_CONFIG],
      trackedKeywords: [kw("jaleco feminino")],
      rankSnapshots: [],
      gscRowsByCountry: null,
      gscStatus: DISCONNECTED_GSC,
      fallbackProjectMarket: FALLBACK_MARKET,
      filters: { device: "all", limit: 100 },
    });

    expect(report.health.available).toBe(false);
    expect(report.health.status).toBe("unavailable");
    expect(report.health.score).toBeNull();
    expect(report.health.substitutedFormula).toBeNull();
    expect(report.health.evaluableQueriesCount).toBe(0);
    expect(report.health.affectedQueriesCount).toBe(0);
    expect(report.health.affectedUrlsCount).toBe(0);
  });

  it("filters items by urlFilter and severity without distorting overall health", () => {
    const catFem1 = "https://jaleca.com.br/categorias/jalecos-femininos";
    const catFem2 = "https://jaleca.com.br/colecoes/jaleco-feminino-acinturado";
    const varMain = "https://jaleca.com.br/jaleco-masculino";
    const varColor = "https://jaleca.com.br/jaleco-masculino-branco";

    const report = analyzeCannibalization({
      projectId: "proj-jaleca",
      configs: [BRAZIL_CONFIG],
      trackedKeywords: [kw("jaleco feminino"), kw("jaleco masculino")],
      rankSnapshots: [
        snap("jaleco feminino", "desktop", catFem1, "2026-11-01T10:00:00Z"),
        snap("jaleco feminino", "desktop", catFem2, "2026-11-10T10:00:00Z"),
      ],
      gscRowsByCountry: new Map([
        [
          "bra",
          [
            gsc("jaleco feminino", catFem1, "DESKTOP", 600, 40),
            gsc("jaleco feminino", catFem2, "DESKTOP", 400, 20),
            gsc("jaleco masculino", varMain, "DESKTOP", 700, 50),
            gsc("jaleco masculino", varColor, "DESKTOP", 150, 10),
          ],
        ],
      ]),
      gscStatus: CONNECTED_GSC,
      fallbackProjectMarket: FALLBACK_MARKET,
      filters: {
        device: "desktop",
        urlFilter: "/colecoes/",
        severity: "high",
        limit: 100,
      },
    });

    expect(report.items).toHaveLength(1);
    expect(report.items[0]?.query).toBe("jaleco feminino");
    expect(report.items[0]?.severity).toBe("high");
    expect(report.totalMatchingCount).toBe(1);
    expect(report.health.evaluableQueriesCount).toBe(2);
    expect(report.health.score).toBe(50);
  });
});
