import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SeoGeoComparison,
  SeoGeoGap,
  SeoGeoRow,
} from "@/types/schemas/opportunities";
import { RecommendationBatchService } from "./recommendationBatches";
import type * as seoGeo from "./seoGeoComparison";
import { SeoGeoService } from "./seoGeoComparison";

// pageKey stays real; recommendations are stored in in-memory SQLite.
const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  runBatch: testDb.runBatch,
}));
vi.mock("./seoGeoComparison", async (importOriginal) => ({
  ...(await importOriginal<typeof seoGeo>()),
  SeoGeoService: { getSeoGeoComparison: vi.fn() },
}));

const context = {
  organizationId: "organization",
  userId: "user",
  userEmail: "user@example.com",
  projectId: "project",
  project: { domain: "jaleca.com.br", locationCode: 2076, languageCode: "pt" },
};

const row = (keyword: string, url: string | null, gap: SeoGeoGap) =>
  ({
    key: keyword,
    keyword,
    url,
    action: "improve",
    organic: null,
    ai: {
      answers: 5,
      mentions: 0,
      citations: 0,
      pageCitations: 0,
      competitorOnly: 3,
      promptIds: [],
    },
    seoState: "weak",
    aiState: "absent",
    gap,
    sampleNotes: [],
  }) satisfies SeoGeoRow;

function comparison(rows: SeoGeoRow[]) {
  return {
    days: 28,
    periodStart: "2026-11-13",
    periodEnd: "2026-12-10",
    gscStatus: "ready",
    aiAnswers: 100,
    market: {
      project: { locationCode: 2076, languageCode: "pt" },
      ai: null,
      compatible: true,
    },
    rows,
    limitations: [],
  } satisfies SeoGeoComparison;
}

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const load = (
  cursor?: string,
  batchSize = 150,
  options: { projectId?: string; regenerate?: boolean } = {},
) =>
  RecommendationBatchService.getRecommendationBatch({
    context: { ...context, projectId: options.projectId ?? "project" },
    days: 28,
    cursor,
    batchSize,
    regenerate: options.regenerate,
  });

beforeEach(async () => {
  await testDb.seedProject();
  vi.mocked(SeoGeoService.getSeoGeoComparison).mockResolvedValue(
    comparison([
      // 400 terms with both gaps: one SEO and one AI recommendation each.
      ...range(400).map((i) =>
        row(`jaleco modelo ${i}`, `https://jaleca.com.br/p${i}`, "both"),
      ),
      // The same SEO recommendation again: other case, accent, www and slash.
      ...range(100).map((i) =>
        row(
          `JALECO modélo ${i}`,
          `https://www.jaleca.com.br/p${i}/`,
          "seo_gap",
        ),
      ),
      ...range(50).map((i) => row(`sem amostra ${i}`, null, "incomparable")),
      ...range(30).map((i) => row(`alinhado ${i}`, null, "aligned")),
    ]),
  );
});

describe("monthly recommendation batches", () => {
  it("serves 800 distinct recommendations across resumable batches", async () => {
    const keys: string[] = [];
    let cursor: string | undefined;
    let first;
    do {
      const page = await load(cursor);
      first ??= page;
      // Resuming from the same cursor returns the same batch.
      expect((await load(cursor)).batch).toEqual(page.batch);
      expect(page.processed).toBe(keys.length);
      keys.push(...page.batch.map((item) => item.key));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(first).toMatchObject({
      distinct: 800,
      duplicates: 100,
      withoutEvidence: 50,
      status: "ready",
      shortfall: 0,
      paidCalls: 0,
    });
    expect(first?.month).toMatch(/^\d{4}-\d{2}$/);
    expect(new Set(keys).size).toBe(800);
  });

  it("reports the shortfall instead of padding when evidence runs out", async () => {
    vi.mocked(SeoGeoService.getSeoGeoComparison).mockResolvedValue(
      comparison(range(120).map((i) => row(`termo ${i}`, null, "seo_gap"))),
    );
    const page = await load(undefined, 200);
    expect(page).toMatchObject({
      distinct: 120,
      status: "insufficient_data",
      shortfall: 680,
      nextCursor: null,
    });
    expect(page.batch).toHaveLength(120);
  });

  it("generates the month once and serves later batches from the database", async () => {
    const first = await load(undefined, 10);
    await load(first.nextCursor ?? undefined, 10);
    await load(undefined, 10, { regenerate: true });
    expect(SeoGeoService.getSeoGeoComparison).toHaveBeenCalledTimes(2);
    const again = await load(undefined, 10);
    expect(again.distinct).toBe(800);
    expect(again.batch).toEqual(first.batch);
  });

  it("keeps recommendations and statuses per project", async () => {
    const page = await load(undefined, 1);
    const key = page.batch[0]?.key ?? "";
    await testDb.client.execute(
      "INSERT INTO projects (id, organization_id, name, domain) VALUES ('other', 'organization', 'Other', 'other.com')",
    );
    expect(
      await RecommendationBatchService.setRecommendationStatus({
        projectId: "other",
        key,
        status: "done",
      }),
    ).toEqual({ found: false });
    await RecommendationBatchService.setRecommendationStatus({
      projectId: "project",
      key,
      status: "done",
    });
    vi.mocked(SeoGeoService.getSeoGeoComparison).mockResolvedValueOnce(
      comparison([]),
    );
    expect((await load(undefined, 1, { projectId: "other" })).distinct).toBe(0);
    const regenerated = await load(undefined, 1, { regenerate: true });
    expect(regenerated.batch[0]).toMatchObject({ key, status: "done" });
  });
});
