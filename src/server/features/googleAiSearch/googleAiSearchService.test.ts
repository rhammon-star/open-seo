import { beforeEach, describe, expect, it, vi } from "vitest";
import { GscService } from "@/server/features/gsc/services/GscService";
import type { GscPerformanceInput } from "@/server/features/gsc/searchAnalytics";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import { GoogleAiSearchService } from "./googleAiSearchService";

vi.mock("@/server/features/gsc/services/GscService", async () => ({
  GscService: { getPerformance: vi.fn() },
  GscNotConnectedError: (await import("@/server/lib/gscErrors"))
    .GscNotConnectedError,
  isExpectedGrantFailure: () => false,
}));
vi.mock(
  "@/server/features/projects/repositories/ProjectNonCommercialPathRepository",
  () => ({
    ProjectNonCommercialPathRepository: { list: async () => ["/blog/"] },
  }),
);

const row = (key: string, clicks: number, impressions: number) => ({
  keys: [key],
  clicks,
  impressions,
  ctr: 0,
  position: 0,
});

const site = "https://jaleca.com.br";
// Overall vs generative AI rows per dimension for the connected project.
const DATA = {
  overall: {
    date: [row("2026-12-01", 100, 1000)],
    page: [
      row(`${site}/jaleco`, 50, 1000),
      row(`${site}/blog/post`, 28, 500),
      row(`${site}/cidade/sp`, 20, 200),
    ],
  },
  generativeAi: {
    date: [row("2026-12-01", 25, 500)],
    page: [
      // Rounding can push AI above the page total; it must be capped.
      row(`${site}/jaleco`, 60, 1200),
      // 2% AI CTR vs 8% on the rest: a 6-point gap.
      row(`${site}/blog/post`, 4, 200),
    ],
  },
};

function rowsFor(input: GscPerformanceInput) {
  const scope = input.scope ?? "overall";
  const dimension = input.dimensions?.[0];
  return dimension === "date" || dimension === "page"
    ? DATA[scope][dimension]
    : [];
}

beforeEach(() => {
  vi.mocked(GscService.getPerformance).mockImplementation(async (input) => {
    if (input.projectId !== "project") {
      throw new GscNotConnectedError(input.projectId);
    }
    return {
      siteUrl: site,
      connectedBy: null,
      request: { startDate: "", endDate: "" },
      rows: rowsFor(input),
    };
  });
});

describe("GoogleAiSearchService.getReport", () => {
  it("computes the AI share and never lets AI exceed the page total", async () => {
    const report = await GoogleAiSearchService.getReport({
      projectId: "project",
      dateRange: "last_28_days",
    });
    if (!report.connected) throw new Error("expected connected");

    expect(report.totals.aiClickShare).toBeCloseTo(0.25);
    expect(report.totals.aiImpressionShare).toBeCloseTo(0.5);
    for (const page of report.pages) {
      expect(page.aiClicks).toBeLessThanOrEqual(page.clicks);
      expect(page.aiImpressions).toBeLessThanOrEqual(page.impressions);
    }
    expect(report.pages[0]).toMatchObject({ aiClicks: 50, restCtr: 0 });
    expect(report.withoutAi.map((p) => p.key)).toEqual([`${site}/cidade/sp`]);
    expect(report.pages.find((p) => p.nonCommercial)?.key).toBe(
      `${site}/blog/post`,
    );
  });

  it("ranks low-CTR-in-AI pages by the CTR gap in points", async () => {
    const report = await GoogleAiSearchService.getReport({
      projectId: "project",
      dateRange: "last_28_days",
    });
    if (!report.connected) throw new Error("expected connected");

    // /jaleco has AI CTR 5% and no rest traffic, so its gap is negative.
    expect(report.lowCtrInAi.map((p) => p.key)).toEqual([`${site}/blog/post`]);
    expect(report.lowCtrInAi[0]?.ctrGapPoints).toBeCloseTo(6);
  });

  it("reads only the requested project's property", async () => {
    const report = await GoogleAiSearchService.getReport({
      projectId: "other",
      dateRange: "last_28_days",
    });

    expect(report).toEqual({ connected: false });
    for (const [input] of vi.mocked(GscService.getPerformance).mock.calls) {
      expect(input.projectId).toBe("other");
    }
  });
});
