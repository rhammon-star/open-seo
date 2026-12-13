import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SeoGeoComparison,
  SeoGeoGap,
  SeoGeoRow,
} from "@/types/schemas/opportunities";
import { RecommendationBatchService } from "./recommendationBatches";
import type * as seoGeo from "./seoGeoComparison";
import { SeoGeoService } from "./seoGeoComparison";

// pageKey stays real; the database behind the comparison is never reached.
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/db", () => ({ db: {} }));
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
const load = (cursor?: string, batchSize = 150) =>
  RecommendationBatchService.getRecommendationBatch({
    context,
    days: 28,
    cursor,
    batchSize,
  });

beforeEach(() => {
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
      month: "2026-12",
      distinct: 800,
      duplicates: 100,
      withoutEvidence: 50,
      status: "ready",
      shortfall: 0,
      paidCalls: 0,
    });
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
});
