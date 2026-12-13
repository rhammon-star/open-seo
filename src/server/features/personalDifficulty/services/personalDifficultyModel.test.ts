import { describe, expect, it } from "vitest";
import { calculatePersonalDifficulty } from "@/server/features/personalDifficulty/services/personalDifficultyModel";
import type { PersonalDifficultySerpItem } from "@/types/schemas/personalDifficulty";

const JALECO_SERP_TOP10: PersonalDifficultySerpItem[] = [
  {
    rank: 1,
    title: "Jaleco Feminino Acinturado",
    url: "https://grandeloja.com.br/jaleco-feminino",
    domain: "grandeloja.com.br",
    description: "Jalecos femininos para médicas e dentistas.",
    referringDomains: 180,
    backlinks: 1400,
  },
  {
    rank: 2,
    title: "Jaleco Feminino Branco",
    url: "https://medroupas.com.br/jaleco-feminino-branco",
    domain: "medroupas.com.br",
    description: "Modelos de jaleco feminino branco.",
    referringDomains: 120,
    backlinks: 900,
  },
  {
    rank: 3,
    title: "Jaleco Feminino Profissional",
    url: "https://jaleca.com.br/categorias/jaleco-feminino",
    domain: "jaleca.com.br",
    description: "Categoria oficial de jaleco feminino.",
    referringDomains: 45,
    backlinks: 320,
  },
  {
    rank: 4,
    title: "Jalecos Femininos",
    url: "https://uniformes.com.br/jalecos-femininos",
    domain: "uniformes.com.br",
    description: "Uniformes e jalecos femininos.",
    referringDomains: 90,
    backlinks: 600,
  },
];

describe("calculatePersonalDifficulty", () => {
  it("exposes factors, weights, coverage, confidence and differentiates two domains for the same term while preserving generalKd", () => {
    const strongEstimate = calculatePersonalDifficulty({
      projectId: "11111111-1111-4111-8111-111111111111",
      keyword: "jaleco feminino",
      targetDomain: "jaleca.com.br",
      generalKd: 48,
      serpItems: JALECO_SERP_TOP10,
      rankTrackingPosition: null,
      gscQueryMatch: { position: 3.2, clicks: 80, impressions: 1200 },
      domainBacklinks: {
        referringDomains: 45,
        backlinks: 320,
        source: "Cache de backlinks",
      },
      auditPages: [
        {
          url: "https://jaleca.com.br/categorias/jaleco-feminino",
          title: "Jaleco Feminino | Jaleca",
          metaDescription: "Jalecos femininos acinturados",
        },
      ],
      gscTopicalPages: [],
    });

    const weakCompetitor = calculatePersonalDifficulty({
      projectId: "11111111-1111-4111-8111-111111111111",
      keyword: "jaleco feminino",
      targetDomain: "lojanova.com.br",
      generalKd: 48,
      serpItems: JALECO_SERP_TOP10,
      rankTrackingPosition: null,
      gscQueryMatch: null,
      domainBacklinks: {
        referringDomains: 2,
        backlinks: 5,
        source: "Cache de backlinks",
      },
      auditPages: [],
      gscTopicalPages: [],
    });

    expect(strongEstimate.generalKd).toBe(48);
    expect(weakCompetitor.generalKd).toBe(48);

    expect(strongEstimate.available).toBe(true);
    expect(strongEstimate.coverage.availableFactorsCount).toBe(3);
    expect(strongEstimate.coverage.weightCoverageRatio).toBe(1);
    expect(strongEstimate.confidence.level).toBe("medium");
    expect(
      strongEstimate.factors.reduce((sum, f) => sum + f.weight, 0),
    ).toBeCloseTo(1);
    expect(
      strongEstimate.factors.reduce((sum, f) => sum + f.effectiveWeight, 0),
    ).toBeCloseTo(1);

    expect(weakCompetitor.available).toBe(true);
    expect(weakCompetitor.coverage.availableFactorsCount).toBe(2);
    expect(weakCompetitor.personalizedDifficulty).toBeGreaterThan(
      strongEstimate.personalizedDifficulty ?? 0,
    );
  });

  it("hides personalized difficulty when evidence is insufficient while preserving generalKd", () => {
    const estimate = calculatePersonalDifficulty({
      projectId: "11111111-1111-4111-8111-111111111111",
      keyword: "jaleco feminino",
      targetDomain: "jaleca.com.br",
      generalKd: 52,
      serpItems: [],
      rankTrackingPosition: {
        position: 8,
        url: "https://jaleca.com.br/jaleco-feminino",
        checkedAt: "2026-12-10T10:00:00Z",
      },
      gscQueryMatch: null,
      domainBacklinks: null,
      auditPages: [],
      gscTopicalPages: [],
    });

    expect(estimate.generalKd).toBe(52);
    expect(estimate.available).toBe(false);
    expect(estimate.personalizedDifficulty).toBeNull();
    expect(estimate.hiddenReason).toContain("evidência insuficiente");
    expect(estimate.confidence.level).toBe("low");
    expect(estimate.coverage.availableFactorsCount).toBe(1);
  });
});
