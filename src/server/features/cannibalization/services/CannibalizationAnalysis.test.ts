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

const PORTUGAL_CONFIG: CannibalizationConfigRow = {
  id: "22222222-2222-4222-8222-222222222222",
  projectId: "proj-jaleca",
  domain: "jaleca.com.br",
  locationCode: 2620,
  languageCode: "pt",
  locationName: null,
  devices: "desktop",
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

describe("analyzeCannibalization — Jaleca classifications", () => {
  it("detects probable_conflict when two substitute categories compete for 'jaleco feminino'", () => {
    const u1 = "https://jaleca.com.br/categorias/jalecos-femininos";
    const u2 = "https://jaleca.com.br/colecoes/jaleco-feminino-acinturado";
    const report = analyzeCannibalization({
      projectId: "proj-jaleca",
      configs: [BRAZIL_CONFIG],
      trackedKeywords: [kw("jaleco feminino")],
      rankSnapshots: [
        snap("jaleco feminino", "mobile", u1, "2026-10-01T10:00:00Z", {
          position: 7,
        }),
        snap("jaleco feminino", "mobile", u2, "2026-10-15T10:00:00Z", {
          position: 9,
        }),
        snap("jaleco feminino", "mobile", u1, "2026-11-01T10:00:00Z", {
          position: 6,
        }),
        snap("jaleco feminino", "mobile", u2, "2026-11-15T10:00:00Z", {
          position: 8,
        }),
      ],
      gscRowsByCountry: new Map([
        [
          "bra",
          [
            gsc("jaleco feminino", u1, "MOBILE", 720, 42),
            gsc("jaleco feminino", u2, "MOBILE", 480, 19),
          ],
        ],
      ]),
      gscStatus: CONNECTED_GSC,
      fallbackProjectMarket: FALLBACK_MARKET,
      filters: { device: "mobile", limit: 50 },
    });

    const diag = report.items[0];
    expect(report.items).toHaveLength(1);
    expect(diag?.classification).toBe("probable_conflict");
    expect(diag?.isHypothesis).toBe(false);
    expect(diag?.confidence.level).toBe("high");
    expect(diag?.metrics.gscTotalImpressions).toBe(1200);
    expect(diag?.metrics.gscTotalClicks).toBe(61);
    expect(diag?.metrics.secondaryUrlShare).toBeCloseTo(0.4);
    expect(diag?.metrics.rankTrackingSwitchCount).toBe(3);
    expect(diag?.evidences.map((e) => e.axis)).toEqual(
      expect.arrayContaining(["impressions", "alternation", "intent"]),
    );
  });

  it("classifies useful size and color variants as legitimate_variant for 'jaleco feminino'", () => {
    const main = "https://jaleca.com.br/jaleco-feminino";
    const color = "https://jaleca.com.br/jaleco-feminino-branco";
    const size = "https://jaleca.com.br/jaleco-feminino-plus-size?tamanho=gg";
    const report = analyzeCannibalization({
      projectId: "proj-jaleca",
      configs: [BRAZIL_CONFIG],
      trackedKeywords: [kw("jaleco feminino")],
      rankSnapshots: [
        snap("jaleco feminino", "desktop", main, "2026-10-01T10:00:00Z", {
          position: 4,
        }),
        snap("jaleco feminino", "desktop", main, "2026-11-01T10:00:00Z", {
          position: 4,
        }),
      ],
      gscRowsByCountry: new Map([
        [
          "bra",
          [
            gsc("jaleco feminino", main, "DESKTOP", 900, 68),
            gsc("jaleco feminino", color, "DESKTOP", 180, 14),
            gsc("jaleco feminino", size, "DESKTOP", 120, 9),
          ],
        ],
      ]),
      gscStatus: CONNECTED_GSC,
      fallbackProjectMarket: FALLBACK_MARKET,
      filters: { device: "desktop", limit: 50 },
    });

    const diag = report.items[0];
    expect(diag?.classification).toBe("legitimate_variant");
    expect(diag?.urls.find((u) => u.url === color)?.pageRole).toBe("variant");
    expect(
      diag?.urls.find((u) => u.url === size)?.variantAttributes.sizes,
    ).toEqual(expect.arrayContaining(["plus-size", "gg"]));
  });

  it("classifies trailing slash and UTM variations as technical duplication", () => {
    const u1 = "https://jaleca.com.br/jaleco-feminino";
    const u2 = "https://jaleca.com.br/jaleco-feminino/";
    const u3 = "https://jaleca.com.br/jaleco-feminino/?utm_source=instagram";
    const report = analyzeCannibalization({
      projectId: "proj-jaleca",
      configs: [BRAZIL_CONFIG],
      trackedKeywords: [kw("jaleco feminino")],
      rankSnapshots: [
        snap("jaleco feminino", "desktop", u1, "2026-10-01T10:00:00Z"),
        snap("jaleco feminino", "desktop", u2, "2026-10-20T10:00:00Z"),
      ],
      gscRowsByCountry: new Map([
        [
          "bra",
          [
            gsc("jaleco feminino", u1, "DESKTOP", 500, 30),
            gsc("jaleco feminino", u3, "DESKTOP", 310, 15),
          ],
        ],
      ]),
      gscStatus: CONNECTED_GSC,
      fallbackProjectMarket: FALLBACK_MARKET,
      filters: { device: "desktop", limit: 50 },
    });

    const diag = report.items[0];
    expect(diag?.classification).toBe("duplication");
    expect(
      diag?.evidences.some((e) => e.label === "Sinais de duplicação técnica"),
    ).toBe(true);
  });

  it("classifies low-volume single-URL queries as inconclusive", () => {
    const report = analyzeCannibalization({
      projectId: "proj-jaleca",
      configs: [BRAZIL_CONFIG],
      trackedKeywords: [kw("jaleco bordado")],
      rankSnapshots: [
        snap(
          "jaleco bordado",
          "desktop",
          "https://jaleca.com.br/jaleco-bordado",
          "2026-11-01T10:00:00Z",
          {
            position: 9,
          },
        ),
      ],
      gscRowsByCountry: new Map([
        [
          "bra",
          [
            gsc(
              "jaleco bordado",
              "https://jaleca.com.br/jaleco-bordado",
              "DESKTOP",
              14,
              1,
            ),
          ],
        ],
      ]),
      gscStatus: CONNECTED_GSC,
      fallbackProjectMarket: FALLBACK_MARKET,
      filters: { device: "desktop", limit: 50 },
    });

    expect(report.items[0]?.classification).toBe("inconclusive");
    expect(report.items[0]?.confidence.level).toBe("low");
  });
});

describe("analyzeCannibalization — hypothesis mode and market isolation", () => {
  it("marks diagnoses as hypothesis without fabricating clicks when GSC is disconnected", () => {
    const u1 = "https://jaleca.com.br/categorias/jaleco-feminino";
    const u2 = "https://jaleca.com.br/colecoes/jalecos-para-medicas";
    const report = analyzeCannibalization({
      projectId: "proj-jaleca",
      configs: [BRAZIL_CONFIG],
      trackedKeywords: [kw("jaleco feminino"), kw("jaleco masculino")],
      rankSnapshots: [
        snap("jaleco feminino", "mobile", u1, "2026-10-01T10:00:00Z", {
          position: 6,
        }),
        snap("jaleco feminino", "mobile", u2, "2026-10-15T10:00:00Z", {
          position: 8,
        }),
        snap("jaleco feminino", "mobile", u1, "2026-11-01T10:00:00Z", {
          position: 7,
        }),
        snap("jaleco feminino", "mobile", u2, "2026-11-15T10:00:00Z", {
          position: 9,
        }),
        snap(
          "jaleco masculino",
          "mobile",
          "https://jaleca.com.br/jaleco-masculino",
          "2026-11-15T10:00:00Z",
          {
            position: 3,
          },
        ),
      ],
      gscRowsByCountry: null,
      gscStatus: DISCONNECTED_GSC,
      fallbackProjectMarket: FALLBACK_MARKET,
      filters: { device: "mobile", limit: 50 },
    });

    expect(report.gscStatus.connected).toBe(false);
    expect(report.summary.hypothesisCount).toBe(2);

    const feminino = report.items.find((i) => i.query === "jaleco feminino");
    expect(feminino?.classification).toBe("probable_conflict");
    expect(feminino?.isHypothesis).toBe(true);
    expect(feminino?.confidence.level).toBe("medium");
    expect(feminino?.metrics.gscTotalClicks).toBeNull();
    expect(feminino?.metrics.gscTotalImpressions).toBeNull();
    expect(feminino?.metrics.primaryUrlShare).toBeNull();
    expect(feminino?.urls.every((u) => u.gsc === null)).toBe(true);

    const masculino = report.items.find((i) => i.query === "jaleco masculino");
    expect(masculino?.classification).toBe("inconclusive");
    expect(masculino?.isHypothesis).toBe(true);
    expect(masculino?.metrics.gscTotalClicks).toBeNull();
  });

  it("isolates analysis by market (country) and device", () => {
    const report = analyzeCannibalization({
      projectId: "proj-jaleca",
      configs: [BRAZIL_CONFIG, PORTUGAL_CONFIG],
      trackedKeywords: [
        kw("jaleco feminino", BRAZIL_CONFIG.id),
        kw("jaleco feminino", PORTUGAL_CONFIG.id),
      ],
      rankSnapshots: [
        snap(
          "jaleco feminino",
          "desktop",
          "https://jaleca.com.br/jaleco-feminino",
          "2026-11-01T10:00:00Z",
          {
            position: 4,
            configId: BRAZIL_CONFIG.id,
          },
        ),
      ],
      gscRowsByCountry: new Map([
        [
          "bra",
          [
            gsc(
              "jaleco feminino",
              "https://jaleca.com.br/jaleco-feminino",
              "DESKTOP",
              400,
              25,
            ),
          ],
        ],
        [
          "prt",
          [
            gsc(
              "jaleco feminino",
              "https://jaleca.com.br/pt/jaleco-feminino",
              "DESKTOP",
              120,
              8,
            ),
            gsc(
              "jaleco feminino",
              "https://jaleca.com.br/pt/bata-medica-feminina",
              "DESKTOP",
              100,
              6,
            ),
          ],
        ],
      ]),
      gscStatus: CONNECTED_GSC,
      fallbackProjectMarket: FALLBACK_MARKET,
      filters: { device: "desktop", limit: 50 },
    });

    const brItem = report.items.find(
      (i) => i.market.configId === BRAZIL_CONFIG.id,
    );
    const ptItem = report.items.find(
      (i) => i.market.configId === PORTUGAL_CONFIG.id,
    );

    expect(brItem?.classification).toBe("inconclusive");
    expect(brItem?.metrics.gscTotalImpressions).toBe(400);
    expect(ptItem?.classification).toBe("probable_conflict");
    expect(ptItem?.metrics.gscTotalImpressions).toBe(220);
  });
});
