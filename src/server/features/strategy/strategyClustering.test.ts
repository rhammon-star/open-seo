import { describe, expect, it } from "vitest";
import {
  buildSuggestedStrategyGroups,
  type ClusterCandidateKeyword,
} from "@/server/features/strategy/services/strategyClustering";
import {
  computeSerpOverlap,
  detectStrategyConflicts,
  inferStrategyPageType,
  normalizeStrategyTargetUrl,
  resolveStrategyIntent,
} from "@/shared/strategy";
import type {
  StrategyCannibalizationSignal,
  StrategyExistingUrlOption,
  StrategyKeywordItem,
} from "@/types/schemas/strategy";

function makeCandidate(
  overrides: Partial<StrategyKeywordItem> & { id: string; keyword: string },
  serpUrls: string[] = [],
): ClusterCandidateKeyword {
  const intent =
    overrides.intent ?? resolveStrategyIntent(overrides.keyword, null);
  const inferredPageType =
    overrides.inferredPageType ??
    inferStrategyPageType({
      keyword: overrides.keyword,
      intent,
      serpUrls,
      tagNames: (overrides.tags ?? []).map((t) => t.name),
    });

  return {
    serpUrls,
    item: {
      searchVolume: 500,
      keywordDifficulty: 32,
      personalDifficulty: 24,
      personalDifficultyConfidence: "medium",
      isPrimary: false,
      tags: [],
      rankingUrl: null,
      rankingPosition: null,
      hasCachedSerp: serpUrls.length > 0,
      ...overrides,
      intent,
      inferredPageType,
    },
  };
}

describe("strategyClustering", () => {
  it("clusters terms with >= 30% SERP overlap and keeps low-overlap SERPs separate", () => {
    const sharedSerp = [
      "https://loja1.com.br/jaleco-feminino",
      "https://loja2.com.br/jalecos-femininos",
      "https://loja3.com.br/jaleco-acinturado",
      "https://loja4.com.br/moda-branca",
      "https://loja5.com.br/jalecos",
    ];
    const distinctSerp = [
      "https://blog1.com.br/como-lavar-jaleco",
      "https://blog2.com.br/tirar-mancha-jaleco",
      "https://blog3.com.br/cuidados-tecido",
      "https://blog4.com.br/dicas-lavagem",
      "https://blog5.com.br/jaleco-limpo",
    ];

    expect(computeSerpOverlap(sharedSerp, sharedSerp.slice(0, 3))).toBe(1);
    expect(computeSerpOverlap(sharedSerp, distinctSerp)).toBe(0);

    const groups = buildSuggestedStrategyGroups({
      projectDomain: "jaleca.com.br",
      existingUrls: [],
      candidates: [
        makeCandidate(
          { id: "kw-1", keyword: "jaleco feminino", searchVolume: 2400 },
          sharedSerp,
        ),
        makeCandidate(
          {
            id: "kw-2",
            keyword: "jaleco feminino acinturado",
            searchVolume: 1100,
          },
          [
            "https://www.loja1.com.br/jaleco-feminino/",
            "https://loja2.com.br/jalecos-femininos?utm=1",
            "https://outra.com.br/x",
            "https://outra2.com.br/y",
            "https://outra3.com.br/z",
          ],
        ),
        makeCandidate(
          { id: "kw-3", keyword: "como lavar jaleco branco", searchVolume: 900 },
          distinctSerp,
        ),
      ],
    });

    expect(groups).toHaveLength(2);
    const categoryGroup = groups.find((g) => g.primaryKeyword === "jaleco feminino");
    const guideGroup = groups.find(
      (g) => g.primaryKeyword === "como lavar jaleco branco",
    );

    expect(categoryGroup?.groupingBasis).toBe("serp_overlap");
    expect(categoryGroup?.serpOverlapScore).toBeGreaterThanOrEqual(0.3);
    expect(categoryGroup?.keywords.map((k) => k.id)).toEqual(["kw-1", "kw-2"]);
    expect(categoryGroup?.metrics.totalSearchVolume).toBe(3500);

    expect(guideGroup?.intent).toBe("informational");
    expect(guideGroup?.pageType).toBe("guide");
    expect(guideGroup?.keywords.map((k) => k.id)).toEqual(["kw-3"]);
  });

  it("clusters by tags and intent without SERP cache while separating guide vs category", () => {
    const tagFeminino = {
      id: "tag-1",
      name: "Categoria Feminina",
      normalizedName: "categoria feminina",
      color: "blue",
    };

    const groups = buildSuggestedStrategyGroups({
      projectDomain: "jaleca.com.br",
      existingUrls: [
        {
          url: "https://jaleca.com.br/categorias/jaleco-feminino",
          normalizedUrl: "jaleca.com.br/categorias/jaleco-feminino",
          source: "key_page",
          label: "Jaleco Feminino",
          role: "hub",
          topic: "jaleco feminino profissional",
        } satisfies StrategyExistingUrlOption,
      ],
      candidates: [
        makeCandidate({
          id: "kw-a",
          keyword: "jaleco feminino",
          searchVolume: 2000,
          tags: [tagFeminino],
        }),
        makeCandidate({
          id: "kw-b",
          keyword: "jalecos femininos modernos",
          searchVolume: 800,
          tags: [tagFeminino],
        }),
        makeCandidate({
          id: "kw-c",
          keyword: "como escolher jaleco feminino",
          searchVolume: 600,
          intent: "informational",
          inferredPageType: "guide",
        }),
      ],
    });

    expect(groups).toHaveLength(2);
    const cat = groups.find((g) => g.pageType === "category");
    const guide = groups.find((g) => g.pageType === "guide");

    expect(cat?.groupingBasis).toBe("tag_intent");
    expect(cat?.targetType).toBe("existing");
    expect(cat?.targetUrl).toBe(
      "https://jaleca.com.br/categorias/jaleco-feminino",
    );
    expect(cat?.keywords.map((k) => k.id)).toEqual(["kw-a", "kw-b"]);

    expect(guide?.targetType).toBe("proposed");
    expect(guide?.targetUrl).toBe(
      "https://jaleca.com.br/blog/como-escolher-jaleco-feminino",
    );
  });
});

describe("detectStrategyConflicts", () => {
  it("flags duplicate target URLs across normalized variants, cannibalization cases, and ranking mismatches", () => {
    expect(
      normalizeStrategyTargetUrl("/categorias/jaleco-feminino/", "jaleca.com.br"),
    ).toBe("jaleca.com.br/categorias/jaleco-feminino");
    expect(
      normalizeStrategyTargetUrl(
        "https://www.jaleca.com.br/categorias/jaleco-feminino?page=2",
        "jaleca.com.br",
      ),
    ).toBe("jaleca.com.br/categorias/jaleco-feminino");

    const cannibalizationSignals: StrategyCannibalizationSignal[] = [
      {
        caseId: "case-1",
        query: "jaleco feminino",
        normalizedQuery: "jaleco feminino",
        severity: "high",
        classification: "probable_conflict",
        primaryUrl: "https://jaleca.com.br/categorias/jaleco-feminino",
        urls: [
          "https://jaleca.com.br/categorias/jaleco-feminino",
          "https://jaleca.com.br/produtos/jaleco-feminino-branco",
        ],
        normalizedUrls: [
          "jaleca.com.br/categorias/jaleco-feminino",
          "jaleca.com.br/produtos/jaleco-feminino-branco",
        ],
      },
    ];

    const conflicts = detectStrategyConflicts({
      projectDomain: "jaleca.com.br",
      cannibalizationSignals,
      groups: [
        {
          id: "g-1",
          name: "Jaleco feminino",
          targetUrl: "https://jaleca.com.br/categorias/jaleco-feminino",
          normalizedTargetUrl: "jaleca.com.br/categorias/jaleco-feminino",
          keywords: [
            {
              keyword: "jaleco feminino",
              rankingUrl: "https://jaleca.com.br/categorias/jaleco-feminino",
            },
          ],
        },
        {
          id: "g-2",
          name: "Jaleco médico feminino",
          targetUrl: "/categorias/jaleco-feminino/",
          normalizedTargetUrl: "jaleca.com.br/categorias/jaleco-feminino",
          keywords: [
            {
              keyword: "jaleco médico feminino",
              rankingUrl: "https://jaleca.com.br/produtos/jaleco-medico",
            },
          ],
        },
      ],
    });

    const g1Types = (conflicts.get("g-1") ?? []).map((c) => c.type);
    const g2Types = (conflicts.get("g-2") ?? []).map((c) => c.type);

    expect(g1Types).toContain("duplicate_target_url");
    expect(g1Types).toContain("cannibalization_case");
    expect(g2Types).toContain("duplicate_target_url");
    expect(g2Types).toContain("cannibalization_case");
    expect(g2Types).toContain("ranking_url_conflict");
  });
});
