import { describe, expect, it } from "vitest";
import {
  filterOpportunityItems,
  formatOpportunityCurrency,
  sortOpportunityItems,
} from "@/shared/opportunities";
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
    revenue: null,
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
      filterOpportunityItems(items, {
        action: "all",
        onlyWithProduct: true,
      }).map((i) => i.key),
    ).toEqual(["a"]);
  });
});

describe("sortOpportunityItems", () => {
  it("preserves SEO priority order when GA4 revenue is absent", () => {
    const items = [
      makeItem({ key: "low", keyword: "low", priority: 55 }),
      makeItem({ key: "high", keyword: "high", priority: 88 }),
      makeItem({ key: "mid", keyword: "mid", priority: 70 }),
    ];

    expect(
      sortOpportunityItems(items, "estimated_revenue").map((i) => i.key),
    ).toEqual(["high", "mid", "low"]);
  });

  it("orders by non-duplicated estimated revenue and breaks ties by SEO priority", () => {
    const items = [
      makeItem({
        key: "seo-first",
        keyword: "seo-first",
        priority: 90,
        revenue: {
          currencyCode: "BRL",
          observed: null,
          estimate: {
            currencyCode: "BRL",
            incrementalClicks: { min: 40, base: 80, max: 120 },
            revenue: { min: 400, base: 800, max: 1200 },
            conversionRate: 0.04,
            averageTicket: 250,
            rateSource: "landing_page",
            confidence: "high",
            confidenceScore: 80,
            assumptions: [],
          },
          deduplication: null,
        },
      }),
      makeItem({
        key: "duplicate-ignored",
        keyword: "duplicate-ignored",
        priority: 85,
        revenue: {
          currencyCode: "BRL",
          observed: null,
          estimate: {
            currencyCode: "BRL",
            incrementalClicks: { min: 200, base: 400, max: 600 },
            revenue: { min: 5000, base: 10000, max: 15000 },
            conversionRate: 0.05,
            averageTicket: 500,
            rateSource: "landing_page",
            confidence: "high",
            confidenceScore: 90,
            assumptions: [],
          },
          deduplication: {
            isDuplicate: true,
            primaryKey: "rev-leader",
            primaryKeyword: "rev-leader",
            matchType: "product",
            reason: "Duplicado",
          },
        },
      }),
      makeItem({
        key: "rev-leader",
        keyword: "rev-leader",
        priority: 68,
        revenue: {
          currencyCode: "BRL",
          observed: null,
          estimate: {
            currencyCode: "BRL",
            incrementalClicks: { min: 100, base: 200, max: 300 },
            revenue: { min: 1500, base: 3000, max: 4500 },
            conversionRate: 0.05,
            averageTicket: 300,
            rateSource: "landing_page",
            confidence: "high",
            confidenceScore: 85,
            assumptions: [],
          },
          deduplication: null,
        },
      }),
    ];

    expect(
      sortOpportunityItems(items, "estimated_revenue").map((i) => i.key),
    ).toEqual(["rev-leader", "seo-first", "duplicate-ignored"]);
    expect(
      sortOpportunityItems(items, "seo_priority").map((i) => i.key),
    ).toEqual(["seo-first", "duplicate-ignored", "rev-leader"]);
  });

  it("formats currency values in pt-BR without crashing on unknown codes", () => {
    expect(formatOpportunityCurrency(2700, "BRL")).toContain("2.700");
    expect(formatOpportunityCurrency(1500, "INVALID")).toContain("1.500");
  });
});
