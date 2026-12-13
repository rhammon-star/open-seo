import { describe, expect, it } from "vitest";
import { filterOpportunityItems } from "@/shared/opportunities";
import type { OpportunityItem } from "@/types/schemas/opportunities";

function makeItem(overrides: Partial<OpportunityItem> = {}): OpportunityItem {
  return {
    key: "jaleco feminino",
    keyword: "jaleco feminino",
    relatedKeywords: [],
    action: "improve",
    priority: 76,
    factors: [],
    searchVolume: 1200,
    targetPosition: 9,
    competitor: null,
    suggestedUrl: "https://jaleca.com.br/produtos/jaleco-1001",
    suggestedUrlReason: "Página que já ranqueia em #9.",
    product: { id: "1001", source: "slug_id" },
    conflictUrls: [],
    auditGaps: [],
    sources: ["keyword_gap"],
    ...overrides,
  };
}

describe("filterOpportunityItems", () => {
  const items = [
    makeItem({
      key: "a",
      action: "consolidate",
      product: { id: "1001", source: "slug_id" },
    }),
    makeItem({
      key: "b",
      action: "improve",
      product: null,
    }),
    makeItem({
      key: "c",
      action: "create",
      product: null,
    }),
  ];

  it("filters by action and product identifier", () => {
    expect(
      filterOpportunityItems(items, { action: "all", onlyWithProduct: false }),
    ).toHaveLength(3);

    expect(
      filterOpportunityItems(items, {
        action: "consolidate",
        onlyWithProduct: false,
      }).map((i) => i.key),
    ).toEqual(["a"]);

    expect(
      filterOpportunityItems(items, { action: "all", onlyWithProduct: true }).map(
        (i) => i.key,
      ),
    ).toEqual(["a"]);
  });
});
