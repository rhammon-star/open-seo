import { describe, expect, it } from "vitest";
import {
  applySalesDeduplication,
  normalizeOpportunityUrlKey,
} from "@/server/features/opportunities/services/opportunityRevenueDeduplication";
import {
  aggregateGa4LandingPages,
  aggregateGscQueryPages,
  buildItemRevenue,
} from "@/server/features/opportunities/services/opportunityRevenueModel";
import type { OpportunityItem } from "@/types/schemas/opportunities";

function makeItem(overrides: Partial<OpportunityItem> = {}): OpportunityItem {
  return {
    key: "jaleco feminino acinturado",
    keyword: "jaleco feminino acinturado",
    relatedKeywords: [],
    action: "improve",
    priority: 78,
    factors: [],
    searchVolume: 3600,
    targetPosition: 8,
    competitor: null,
    suggestedUrl: "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
    suggestedUrlReason: "Página que já ranqueia em #8.",
    product: { id: "1042", source: "slug_id" },
    conflictUrls: [],
    auditGaps: [],
    sources: ["keyword_gap"],
    revenue: null,
    ...overrides,
  };
}

describe("normalizeOpportunityUrlKey", () => {
  it("normalizes www, trailing slashes, tracking params, and preserves product SKU params", () => {
    expect(
      normalizeOpportunityUrlKey(
        "https://www.Jaleca.com.br/Produtos/Jaleco-1042/?utm_source=google&fbclid=123",
      ),
    ).toBe("jaleca.com.br/produtos/jaleco-1042");

    expect(
      normalizeOpportunityUrlKey(
        "http://jaleca.com.br/colecao?utm_medium=cpc&sku=JAL-420",
      ),
    ).toBe("jaleca.com.br/colecao?sku=JAL-420");

    expect(normalizeOpportunityUrlKey("/jaleco-branco")).toBeNull();
    expect(normalizeOpportunityUrlKey("(not set)")).toBeNull();
  });
});

describe("buildItemRevenue", () => {
  it("crosses GA4 landing pages and GSC query+page rows with separate observed and estimated ranges", () => {
    const ga4ByUrl = aggregateGa4LandingPages([
      {
        hostName: "www.jaleca.com.br",
        landingPage: "/produtos/jaleco-acinturado-1042/?utm_source=google",
        sessions: 600,
        transactions: 24,
        purchaseRevenue: 6000,
      },
      {
        hostName: "jaleca.com.br",
        landingPage: "/produtos/jaleco-acinturado-1042",
        sessions: 400,
        transactions: 16,
        purchaseRevenue: 4000,
      },
    ]);
    const gscByUrl = aggregateGscQueryPages([
      {
        keys: [
          "jaleco feminino acinturado",
          "https://jaleca.com.br/produtos/jaleco-acinturado-1042/",
        ],
        clicks: 60,
        impressions: 2400,
        ctr: 0.025,
        position: 8.2,
      },
    ]);

    const revenue = buildItemRevenue({
      item: makeItem(),
      ga4ByUrl,
      gscByUrl,
      currencyCode: "BRL",
      periodStart: "2026-11-10",
      periodEnd: "2026-12-07",
      periodDays: 28,
      hasLimitedData: false,
    });

    expect(revenue).not.toBeNull();
    expect(revenue?.currencyCode).toBe("BRL");
    expect(revenue?.observed).toEqual({
      periodStart: "2026-11-10",
      periodEnd: "2026-12-07",
      sessions: 1000,
      transactions: 40,
      revenue: 10000,
      conversionRate: 0.04,
      averageTicket: 250,
      gscClicks: 60,
      gscImpressions: 2400,
      gscCtr: 0.025,
      gscPosition: 8.2,
    });
    expect(revenue?.estimate).not.toBeNull();
    expect(revenue?.estimate?.conversionRate).toBeCloseTo(0.04);
    expect(revenue?.estimate?.averageTicket).toBeCloseTo(250);
    expect(revenue?.estimate?.incrementalClicks).toEqual({
      min: 108,
      base: 270,
      max: 450,
    });
    expect(revenue?.estimate?.revenue).toEqual({
      min: 1080,
      base: 2700,
      max: 4500,
    });
    expect(revenue?.estimate?.confidence).toBe("high");
    expect(revenue?.estimate?.assumptions.length).toBeGreaterThanOrEqual(4);
  });

  it("keeps observed zeros and avoids inventing estimates when a landing page has zero transactions", () => {
    const ga4ByUrl = aggregateGa4LandingPages([
      {
        hostName: "jaleca.com.br",
        landingPage: "/blog/como-lavar-jaleco",
        sessions: 500,
        transactions: 0,
        purchaseRevenue: 0,
      },
    ]);

    const revenue = buildItemRevenue({
      item: makeItem({
        key: "como lavar jaleco",
        keyword: "como lavar jaleco",
        suggestedUrl: "https://jaleca.com.br/blog/como-lavar-jaleco",
        product: null,
      }),
      ga4ByUrl,
      gscByUrl: new Map(),
      currencyCode: "BRL",
      periodStart: "2026-11-10",
      periodEnd: "2026-12-07",
      periodDays: 28,
      hasLimitedData: false,
    });

    expect(revenue?.observed?.sessions).toBe(500);
    expect(revenue?.observed?.revenue).toBe(0);
    expect(revenue?.estimate).toBeNull();
  });

  it("merges hostName (not set) Measurement Protocol transactions into the single canonical host without inflating sessions", () => {
    const ga4ByUrl = aggregateGa4LandingPages([
      {
        hostName: "jaleca.com.br",
        landingPage: "/produtos/jaleco-acinturado-1042",
        sessions: 200,
        transactions: 0,
        purchaseRevenue: 0,
      },
      {
        hostName: "(not set)",
        landingPage: "/produtos/jaleco-acinturado-1042",
        sessions: 4,
        transactions: 4,
        purchaseRevenue: 1000,
      },
    ]);

    const revenue = buildItemRevenue({
      item: makeItem(),
      ga4ByUrl,
      gscByUrl: new Map(),
      currencyCode: "BRL",
      periodStart: "2026-11-18",
      periodEnd: "2026-12-15",
      periodDays: 28,
      hasLimitedData: false,
    });

    expect(revenue?.observed).toMatchObject({
      sessions: 200,
      transactions: 4,
      revenue: 1000,
      conversionRate: 0.02,
      averageTicket: 250,
    });
    expect(revenue?.estimate).not.toBeNull();
  });
});

describe("applySalesDeduplication", () => {
  it("prevents double-counting estimated revenue across opportunities sharing the same product or normalized URL", () => {
    const ga4ByUrl = aggregateGa4LandingPages([
      {
        hostName: "jaleca.com.br",
        landingPage: "/produtos/jaleco-acinturado-1042",
        sessions: 500,
        transactions: 20,
        purchaseRevenue: 5000,
      },
      {
        hostName: "jaleca.com.br",
        landingPage: "/outlet/jaleco-1042",
        sessions: 300,
        transactions: 12,
        purchaseRevenue: 3000,
      },
    ]);

    const primary = makeItem({
      key: "jaleco acinturado",
      keyword: "jaleco acinturado",
      priority: 85,
      suggestedUrl: "https://jaleca.com.br/produtos/jaleco-acinturado-1042",
      product: { id: "1042", source: "slug_id" },
    });
    const sameProduct = makeItem({
      key: "jaleco acinturado promocao",
      keyword: "jaleco acinturado promocao",
      priority: 72,
      suggestedUrl: "https://jaleca.com.br/outlet/jaleco-1042",
      product: { id: "1042", source: "slug_id" },
    });
    const sameUrl = makeItem({
      key: "jaleco branco medico",
      keyword: "jaleco branco medico",
      priority: 65,
      suggestedUrl:
        "https://www.jaleca.com.br/produtos/jaleco-acinturado-1042/?utm_source=x",
      product: null,
    });

    const enriched = [primary, sameProduct, sameUrl].map((item) => ({
      ...item,
      revenue: buildItemRevenue({
        item,
        ga4ByUrl,
        gscByUrl: new Map(),
        currencyCode: "BRL",
        periodStart: "2026-11-10",
        periodEnd: "2026-12-07",
        periodDays: 28,
        hasLimitedData: false,
      }),
    }));

    const { items, deduplicatedCount } = applySalesDeduplication(enriched);

    expect(deduplicatedCount).toBe(2);
    expect(items[0]?.revenue?.deduplication?.isDuplicate).toBe(false);
    expect(items[0]?.revenue?.estimate).not.toBeNull();

    expect(items[1]?.revenue?.deduplication?.isDuplicate).toBe(true);
    expect(items[1]?.revenue?.deduplication?.matchType).toBe("product");
    expect(items[1]?.revenue?.estimate).toBeNull();

    expect(items[2]?.revenue?.deduplication?.isDuplicate).toBe(true);
    expect(items[2]?.revenue?.deduplication?.matchType).toBe("url");
    expect(items[2]?.revenue?.estimate).toBeNull();
  });
});
