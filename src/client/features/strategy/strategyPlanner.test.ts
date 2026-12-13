import { describe, expect, it } from "vitest";
import {
  draftFromSavedGroup,
  previewDraftConflicts,
} from "@/client/features/strategy/strategyEditorState";
import { buildProposedTargetUrl, filterStrategyGroups } from "@/shared/strategy";
import type {
  StrategyGroupItem,
  StrategyKeywordItem,
} from "@/types/schemas/strategy";

function makeKeyword(
  overrides: Partial<StrategyKeywordItem> & { id: string; keyword: string },
): StrategyKeywordItem {
  return {
    searchVolume: 1000,
    keywordDifficulty: 30,
    personalDifficulty: 22,
    personalDifficultyConfidence: "medium",
    intent: "commercial",
    inferredPageType: "category",
    isPrimary: true,
    tags: [],
    rankingUrl: null,
    rankingPosition: null,
    hasCachedSerp: false,
    ...overrides,
  };
}

function makeGroup(
  overrides: Partial<StrategyGroupItem> & { id: string; name: string },
): StrategyGroupItem {
  return {
    projectId: "proj-1",
    intent: "commercial",
    pageType: "category",
    targetType: "existing",
    targetUrl: "https://jaleca.com.br/categorias/jaleco-feminino",
    normalizedTargetUrl: "jaleca.com.br/categorias/jaleco-feminino",
    status: "planned",
    notes: null,
    groupingBasis: "serp_overlap",
    serpOverlapScore: 0.6,
    createdAt: "2026-12-13T00:00:00Z",
    updatedAt: "2026-12-13T00:00:00Z",
    primaryKeyword: "jaleco feminino",
    metrics: {
      keywordCount: 1,
      totalSearchVolume: 1000,
      avgKeywordDifficulty: 30,
      avgPersonalDifficulty: 22,
      personalDifficultyCoverage: 1,
      cachedSerpCoverage: 1,
    },
    tags: [],
    keywords: [makeKeyword({ id: "kw-1", keyword: "jaleco feminino" })],
    conflicts: [],
    ...overrides,
  };
}

describe("strategy planner client helpers", () => {
  it("filters groups by intent, pageType, targetType, tag, search, and conflicts", () => {
    const tagA = {
      id: "t-1",
      name: "Feminino",
      normalizedName: "feminino",
      color: "blue",
    };
    const groups = [
      makeGroup({
        id: "g-1",
        name: "Jaleco feminino",
        intent: "commercial",
        pageType: "category",
        targetType: "existing",
        tags: [tagA],
        conflicts: [
          {
            type: "duplicate_target_url",
            severity: "high",
            message: "Conflito",
            relatedGroupIds: ["g-2"],
            relatedGroupNames: ["Outro"],
            conflictingUrls: ["https://jaleca.com.br/categorias/jaleco-feminino"],
            relatedCaseIds: [],
          },
        ],
      }),
      makeGroup({
        id: "g-2",
        name: "Como lavar jaleco",
        intent: "informational",
        pageType: "guide",
        targetType: "proposed",
        targetUrl: "https://jaleca.com.br/blog/como-lavar-jaleco",
        normalizedTargetUrl: "jaleca.com.br/blog/como-lavar-jaleco",
        keywords: [
          makeKeyword({
            id: "kw-2",
            keyword: "como lavar jaleco",
            intent: "informational",
            inferredPageType: "guide",
          }),
        ],
      }),
    ];

    expect(
      filterStrategyGroups(groups, {
        search: "",
        intent: "all",
        pageType: "all",
        targetType: "all",
        tagId: "all",
        onlyConflicts: true,
      }).map((g) => g.id),
    ).toEqual(["g-1"]);

    expect(
      filterStrategyGroups(groups, {
        search: "lavar",
        intent: "informational",
        pageType: "guide",
        targetType: "proposed",
        tagId: "all",
        onlyConflicts: false,
      }).map((g) => g.id),
    ).toEqual(["g-2"]);

    expect(
      filterStrategyGroups(groups, {
        search: "",
        intent: "all",
        pageType: "all",
        targetType: "all",
        tagId: "t-1",
        onlyConflicts: false,
      }).map((g) => g.id),
    ).toEqual(["g-1"]);
  });

  it("previews duplicate target conflicts live without self-conflicting when editing the same group", () => {
    const existingGroup = makeGroup({
      id: "g-1",
      name: "Jaleco feminino",
      targetUrl: "https://jaleca.com.br/categorias/jaleco-feminino",
      normalizedTargetUrl: "jaleca.com.br/categorias/jaleco-feminino",
    });
    const kw1 = makeKeyword({ id: "kw-1", keyword: "jaleco feminino" });
    const allKeywordsById = new Map([[kw1.id, kw1]]);

    // Editing the same group does not conflict with itself
    const selfConflicts = previewDraftConflicts({
      draft: draftFromSavedGroup(existingGroup),
      savedGroups: [existingGroup],
      cannibalizationSignals: [],
      projectDomain: "jaleca.com.br",
      allKeywordsById,
    });
    expect(selfConflicts).toHaveLength(0);

    // Creating a new group with the same destination URL flags duplicate_target_url
    const duplicateConflicts = previewDraftConflicts({
      draft: {
        ...draftFromSavedGroup(existingGroup),
        groupId: undefined,
        name: "Novo grupo conflitante",
        targetUrl: "/categorias/jaleco-feminino/",
      },
      savedGroups: [existingGroup],
      cannibalizationSignals: [],
      projectDomain: "jaleca.com.br",
      allKeywordsById,
    });
    expect(duplicateConflicts.map((c) => c.type)).toEqual([
      "duplicate_target_url",
    ]);

    expect(
      buildProposedTargetUrl({
        domain: "www.jaleca.com.br",
        pageType: "category",
        primaryKeyword: "Jaleco Médico Feminino",
      }),
    ).toBe("https://jaleca.com.br/categorias/jaleco-medico-feminino");
  });
});
