import { describe, expect, it } from "vitest";
import {
  buildCandidates,
  productFromUrl,
  scoreOpportunity,
  sortOpportunities,
} from "@/server/features/opportunities/services/opportunityModel";
import type { CannibalizationCaseListItem } from "@/types/schemas/cannibalization";
import type { KeywordGapRow } from "@/types/schemas/keywordGap";
import type { PersonalDifficultyEstimate } from "@/types/schemas/personalDifficulty";

function makeGapRow(overrides: Partial<KeywordGapRow> = {}): KeywordGapRow {
  return {
    keyword: "jaleco feminino branco",
    category: "missing",
    absenceCertainty: "proven_absent",
    searchVolume: 1200,
    cpc: 1.5,
    keywordDifficulty: 32,
    targetPosition: null,
    targetUrl: null,
    targetSource: null,
    targetStatus: "proven_absent",
    bestRivalDomain: "rivaljalecos.com.br",
    bestRivalPosition: 2,
    bestRivalUrl: "https://rivaljalecos.com.br/jaleco-feminino-branco",
    bestRivalSource: "dataforseo_ranked_keywords",
    positionDelta: null,
    rivalsRankingCount: 2,
    rivals: [],
    ...overrides,
  };
}

function makeCase(
  overrides: Partial<CannibalizationCaseListItem> = {},
): CannibalizationCaseListItem {
  return {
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
    latestConfidenceScore: 86,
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
      "https://jaleca.com.br/jaleco-feminino-acinturado-antigo",
    ],
    snapshotsCount: 2,
    interventionsCount: 0,
    previousClassification: null,
    trend: "new",
    ...overrides,
  };
}

function makePersonalDifficulty(
  overrides: Partial<PersonalDifficultyEstimate> = {},
): PersonalDifficultyEstimate {
  return {
    projectId: "proj-1",
    keyword: "jaleco feminino",
    targetDomain: "jaleca.com.br",
    generalKd: 40,
    available: true,
    personalizedDifficulty: 22,
    hiddenReason: null,
    confidence: {
      level: "high",
      score: 88,
      reason: "3 fatores disponíveis",
    },
    coverage: {
      availableFactorsCount: 3,
      totalFactorsCount: 3,
      weightCoverageRatio: 1,
      sourcesUsed: ["SERP", "Backlinks", "Auditoria"],
      top10SampleSize: 10,
    },
    factors: [],
    limitations: [],
    ...overrides,
  };
}

describe("productFromUrl", () => {
  it("extracts product identifiers across supported URL conventions and returns null otherwise", () => {
    expect(
      productFromUrl("https://jaleca.com.br/colecao?sku=JAL-420"),
    ).toEqual({ id: "JAL-420", source: "sku_param" });

    expect(
      productFromUrl("https://jaleca.com.br/jaleco-gabardine-p-9012"),
    ).toEqual({ id: "9012", source: "slug_id" });

    expect(
      productFromUrl("https://jaleca.com.br/produtos/jaleco-gabardine-10482"),
    ).toEqual({ id: "10482", source: "slug_id" });

    expect(
      productFromUrl("https://jaleca.com.br/produtos/jaleco-gabardine"),
    ).toEqual({ id: "jaleco-gabardine", source: "product_slug" });

    expect(
      productFromUrl("https://jaleca.com.br/jaleco-branco-slim/p"),
    ).toEqual({ id: "jaleco-branco-slim", source: "product_slug" });

    expect(
      productFromUrl("https://jaleca.com.br/blog/como-lavar-jaleco"),
    ).toBeNull();
    expect(productFromUrl("/jaleco-feminino-branco")).toBeNull();
  });
});

describe("buildCandidates", () => {
  it("distinguishes create, improve (weak or covered by audit title), and consolidate while ignoring closed/non-conflict cases", () => {
    const candidates = buildCandidates({
      gapRows: [
        makeGapRow({
          keyword: "jaleco masculino manga curta",
          category: "missing",
        }),
        makeGapRow({
          keyword: "jaleco odontologico feminino",
          category: "missing",
        }),
        makeGapRow({
          keyword: "scrub feminino cirurgico",
          category: "weak",
          targetPosition: 14,
          targetUrl: "https://jaleca.com.br/produtos/scrub-cirurgico-2055",
        }),
        makeGapRow({
          keyword: "jaleco compartilhado",
          category: "shared",
        }),
      ],
      cases: [
        makeCase(),
        makeCase({
          id: "case-resolved",
          query: "jaleco resolvido",
          status: "resolved",
        }),
        makeCase({
          id: "case-variant",
          query: "jaleco azul",
          latestClassification: "legitimate_variant",
        }),
      ],
      auditPages: [
        {
          url: "https://jaleca.com.br/produtos/jaleco-odontologico-3001",
          title: "Jaleco Odontológico Feminino em Gabardine | Jaleca",
        },
      ],
    });

    const byAction = Object.fromEntries(
      candidates.map((c) => [c.keyword, c.action]),
    );
    expect(byAction).toEqual({
      "jaleco feminino acinturado": "consolidate",
      "scrub feminino cirurgico": "improve",
      "jaleco odontologico feminino": "improve",
      "jaleco masculino manga curta": "create",
    });

    const createCandidate = candidates.find((c) => c.action === "create");
    expect(createCandidate?.suggestedUrl).toBe("/jaleco-masculino-manga-curta");
  });

  it("deduplicates overlapping gap, cannibalization, and shared-page signals without double counting", () => {
    const candidates = buildCandidates({
      gapRows: [
        makeGapRow({
          keyword: "Jaleco Feminino Acinturado",
          category: "weak",
          searchVolume: 2400,
          keywordDifficulty: 28,
          targetPosition: 11,
          targetUrl: "https://jaleca.com.br/produtos/jaleco-acinturado-1042/",
        }),
        // Secondary keyword pointing to a URL already inside the conflict set
        makeGapRow({
          keyword: "jaleco acinturado promocao",
          category: "weak",
          searchVolume: 400,
          targetPosition: 18,
          targetUrl:
            "https://jaleca.com.br/jaleco-feminino-acinturado-antigo",
        }),
        // Duplicate create slug after stopword removal
        makeGapRow({
          keyword: "jaleco para dentista",
          category: "missing",
          searchVolume: 900,
        }),
        makeGapRow({
          keyword: "jaleco dentista",
          category: "missing",
          searchVolume: 1800,
        }),
      ],
      cases: [
        makeCase({
          id: "case-mobile",
          query: "jaleco feminino acinturado",
          primaryUrl: "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
          urls: [
            "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
            "https://jaleca.com.br/jaleco-feminino-acinturado-antigo",
          ],
          latestConfidenceScore: 80,
        }),
        makeCase({
          id: "case-desktop",
          device: "desktop",
          query: "jaléco feminino acinturado",
          primaryUrl: null,
          urls: [
            "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
            "https://jaleca.com.br/jaleco-acinturado-v2",
          ],
          latestConfidenceScore: 92,
        }),
      ],
      auditPages: [],
    });

    expect(candidates).toHaveLength(2);

    const consolidated = candidates.find((c) => c.action === "consolidate");
    expect(consolidated).toBeDefined();
    expect(consolidated?.searchVolume).toBe(2400);
    expect(consolidated?.conflictConfidence).toBe(92);
    expect(consolidated?.competitor?.domain).toBe("rivaljalecos.com.br");
    expect(consolidated?.sources).toEqual(["keyword_gap", "cannibalization"]);
    expect(consolidated?.conflictUrls).toEqual([
      "https://jaleca.com.br/jaleco-feminino-acinturado-antigo",
      "https://jaleca.com.br/jaleco-acinturado-v2",
    ]);
    expect(consolidated?.relatedKeywords).toContain(
      "jaleco acinturado promocao",
    );

    const created = candidates.find((c) => c.action === "create");
    expect(created?.keyword).toBe("jaleco dentista");
    expect(created?.relatedKeywords).toEqual(["jaleco para dentista"]);
  });
});

describe("scoreOpportunity and sortOpportunities", () => {
  it("scores visible demand/chance/confidence factors, attaches product and competitor, and orders by priority", () => {
    const [highCand, lowCand] = buildCandidates({
      gapRows: [
        makeGapRow({
          keyword: "jaleco gabardine feminino",
          category: "weak",
          searchVolume: 4500,
          keywordDifficulty: 55,
          targetPosition: 9,
          targetUrl: "https://jaleca.com.br/produtos/jaleco-gabardine-4410",
        }),
        makeGapRow({
          keyword: "jaleco estampa exclusiva",
          category: "missing",
          absenceCertainty: "incomplete_sample",
          searchVolume: 60,
          keywordDifficulty: 75,
          bestRivalDomain: null,
          bestRivalUrl: null,
          bestRivalPosition: null,
        }),
      ],
      cases: [],
      auditPages: [],
    });

    const highItem = scoreOpportunity(highCand, {
      personalDifficulty: makePersonalDifficulty({
        personalizedDifficulty: 18,
      }),
      auditGaps: ["Title: Incluir 'jaleco gabardine feminino' no title."],
    });
    const lowItem = scoreOpportunity(lowCand, {
      serpItems: [
        {
          rank: 1,
          title: "Jaleco Estampado | Loja Rival",
          url: "https://lojarival.com.br/jaleco-estampado",
          domain: "lojarival.com.br",
          description: "",
          referringDomains: 12,
          backlinks: 30,
        },
      ],
      targetDomain: "jaleca.com.br",
    });

    const ranked = sortOpportunities([lowItem, highItem]);
    expect(ranked.map((i) => i.keyword)).toEqual([
      "jaleco gabardine feminino",
      "jaleco estampa exclusiva",
    ]);

    expect(ranked[0]?.factors.map((f) => f.key)).toEqual([
      "demand",
      "chance",
      "confidence",
    ]);
    expect(ranked[0]?.product).toEqual({ id: "4410", source: "slug_id" });
    expect(ranked[0]?.sources).toEqual([
      "keyword_gap",
      "personal_difficulty",
      "on_page",
    ]);
    expect(ranked[1]?.product).toBeNull();
    expect(ranked[1]?.competitor).toEqual({
      domain: "lojarival.com.br",
      url: "https://lojarival.com.br/jaleco-estampado",
      position: 1,
    });
  });
});
