import { beforeEach, describe, expect, it, vi } from "vitest";
import { AiVisibilityRepository as aiRepo } from "@/server/features/ai-visibility/repositories/AiVisibilityRepository";
import { configuration } from "@/server/features/ai-visibility/services/aiVisibilityTestFixtures";
import { GscService } from "@/server/features/gsc/services/GscService";
import { OpportunitiesService } from "@/server/features/opportunities/services/OpportunitiesService";
import type { OpportunityItem } from "@/types/schemas/opportunities";
import { SeoGeoService } from "./seoGeoComparison";

const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({ runBatch: testDb.runBatch }));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getPerformance: vi.fn() },
}));
vi.mock(
  "@/server/features/opportunities/services/OpportunitiesService",
  () => ({ OpportunitiesService: { getOpportunities: vi.fn() } }),
);

const projectId = "project";
const context = {
  organizationId: "organization",
  userId: "user",
  userEmail: "user@example.com",
  projectId,
  project: { domain: "openseo.so", locationCode: 2840, languageCode: "en" },
};

const item = (keyword: string, suggestedUrl: string | null) =>
  ({
    key: keyword,
    keyword,
    relatedKeywords: [],
    action: "improve",
    priority: 50,
    factors: [],
    searchVolume: null,
    targetPosition: null,
    competitor: null,
    suggestedUrl,
    suggestedUrlReason: "",
    product: null,
    conflictUrls: [],
    auditGaps: [],
    sources: [],
    revenue: null,
  }) satisfies OpportunityItem;

/** One answered prompt per entry, citing the given URLs. */
async function seedAnswers(answers: { text: string; cited: string[] }[]) {
  const createdAt = new Date(Date.now() - 6 * 86_400_000).toISOString();
  const config = configuration({ engines: ["chatgpt"], prompts: [] });
  const prompts = answers.map((answer, index) => ({
    id: `prompt-${index}`,
    trackerId: config.tracker.id,
    topic: "General",
    text: answer.text,
    paused: false,
    archived: false,
    createdAt,
  }));
  await aiRepo.saveConfiguration({ ...config, prompts });
  await aiRepo.createRun(
    {
      id: "run",
      trackerId: config.tracker.id,
      projectId,
      trigger: "baseline",
      status: "completed",
      locationCode: 2840,
      languageCode: "en",
      createdAt,
    },
    prompts.map((prompt) => ({
      id: `obs-${prompt.id}`,
      runId: "run",
      promptId: prompt.id,
      engine: "chatgpt",
      branded: false,
    })),
  );
  for (const [index, answer] of answers.entries()) {
    const observationId = `obs-prompt-${index}`;
    await aiRepo.persistAnswer({
      observationId,
      values: { status: "completed", answerMarkdown: "x" },
      sources: answer.cited.map((url, position) => ({
        id: crypto.randomUUID(),
        observationId,
        url,
        domain: new URL(url).hostname,
        title: null,
        position,
      })),
      matches: [
        { name: "OpenSEO", domain: "openseo.so", own: true },
        { name: "Ahrefs", domain: "ahrefs.com", own: false },
      ].map((brand) => ({
        id: crypto.randomUUID(),
        observationId,
        ...brand,
        mentioned: false,
        cited: answer.cited.some((url) => url.includes(brand.domain)),
        firstMention: null,
      })),
    });
  }
}

beforeEach(async () => {
  await testDb.seedProject();
  vi.mocked(OpportunitiesService.getOpportunities).mockResolvedValue({
    projectId,
    sortBy: "seo_priority",
    counts: { create: 0, improve: 3, consolidate: 0 },
    items: [
      item("rank tracker", "https://openseo.so/rank-tracker"),
      item("keyword research", "https://openseo.so/keywords"),
      item("backlink audit", null),
    ],
    revenueSummary: {
      status: "ga4_not_connected",
      currencyCode: null,
      periodStart: null,
      periodEnd: null,
      ga4MatchedOpportunities: 0,
      gscMatchedOpportunities: 0,
      deduplicatedCount: 0,
      totalObservedRevenue: null,
      totalEstimatedRevenue: null,
    },
    limitations: [],
  });
  vi.mocked(GscService.getPerformance).mockResolvedValue({
    siteUrl: "sc-domain:openseo.so",
    connectedBy: null,
    request: { startDate: "2026-11-01", endDate: "2026-11-28" },
    rows: [
      {
        keys: ["rank tracker", "https://openseo.so/rank-tracker/"],
        clicks: 40,
        impressions: 400,
        ctr: 0.1,
        position: 3,
      },
      {
        keys: ["keyword research", "https://openseo.so/keywords"],
        clicks: 0,
        impressions: 300,
        ctr: 0,
        position: 24,
      },
    ],
  });
});

describe("SEO × GEO comparison", () => {
  it("separates SEO and GEO gaps and flags terms without an AI sample", async () => {
    await seedAnswers([
      { text: "Best rank tracker?", cited: ["https://ahrefs.com/rank"] },
      {
        text: "Free keyword research tools?",
        cited: ["http://www.openseo.so/keywords/"],
      },
    ]);
    const result = await SeoGeoService.getSeoGeoComparison({
      context,
      days: 28,
    });
    expect(result).toMatchObject({ gscStatus: "ready", aiAnswers: 2 });
    expect(result.rows).toMatchObject([
      {
        keyword: "rank tracker",
        organic: { queryClicks: 40, queryPosition: 3, pageClicks: 40 },
        ai: { answers: 1, citations: 0, competitorOnly: 1 },
        gap: "geo_gap",
      },
      {
        keyword: "keyword research",
        organic: { queryClicks: 0, queryPosition: 24 },
        ai: { answers: 1, citations: 1, pageCitations: 1 },
        gap: "seo_gap",
      },
      {
        keyword: "backlink audit",
        aiState: "no_sample",
        gap: "incomparable",
      },
    ]);
    expect(result.rows[2]?.sampleNotes).toContain(
      "Nenhum prompt de IA monitorado cobre este termo.",
    );
  });

  it("filters Search Console by the project country", async () => {
    await SeoGeoService.getSeoGeoComparison({ context, days: 28 });
    expect(GscService.getPerformance).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [
          { dimension: "country", operator: "equals", expression: "usa" },
        ],
      }),
    );
  });

  it("matches a prompt by intent despite plural, accents and word order", async () => {
    vi.mocked(OpportunitiesService.getOpportunities).mockResolvedValue({
      ...(await OpportunitiesService.getOpportunities({ context, limit: 30 })),
      items: [item("jalecos femininos brancos", null)],
    });
    await seedAnswers([
      { text: "Qual jaleco branco feminino comprar?", cited: [] },
    ]);
    const result = await SeoGeoService.getSeoGeoComparison({
      context,
      days: 28,
    });
    expect(result.rows[0]?.ai.answers).toBe(1);
  });

  it("marks every row incomparable when AI collects in another market", async () => {
    await seedAnswers([
      { text: "Best rank tracker?", cited: ["https://openseo.so/rank"] },
    ]);
    const result = await SeoGeoService.getSeoGeoComparison({
      context: {
        ...context,
        project: { ...context.project, locationCode: 2076, languageCode: "pt" },
      },
      days: 28,
    });
    expect(result.market.compatible).toBe(false);
    expect(result.rows[0]).toMatchObject({
      aiState: "cited",
      gap: "incomparable",
    });
  });
});
