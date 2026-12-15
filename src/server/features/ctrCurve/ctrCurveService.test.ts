import { beforeEach, describe, expect, it, vi } from "vitest";
import { GscService } from "@/server/features/gsc/services/GscService";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { CtrCurveService } from "./ctrCurveService";

vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getPerformance: vi.fn() },
}));
vi.mock(
  "@/server/features/projects/repositories/ProjectNonCommercialPathRepository",
  () => ({
    ProjectNonCommercialPathRepository: { list: vi.fn(async () => ["/blog/"]) },
  }),
);

const row = (
  query: string,
  page: string,
  position: number,
  impressions: number,
  clicks: number,
): GscSearchAnalyticsRow => ({
  keys: [query, page],
  clicks,
  impressions,
  ctr: clicks / impressions,
  position,
});

const performance = (rows: GscSearchAnalyticsRow[]) => ({
  siteUrl: "sc-domain:jaleca.com.br",
  connectedBy: null,
  request: { startDate: "", endDate: "" },
  rows,
});

const report = () =>
  CtrCurveService.getReport({
    projectId: "p",
    projectName: "Jaleca",
    domain: "jaleca.com.br",
    curve: "reference",
  });

describe("CtrCurveService", () => {
  beforeEach(() => {
    vi.mocked(GscService.getPerformance).mockResolvedValue(
      performance([
        row("jaleco branco", "https://x.com/a", 5.2, 600, 6),
        row("jaleco azul", "https://x.com/a", 4.8, 400, 4),
        row("jaleca jaleco", "https://x.com/brand", 1, 1000, 500),
        row("jaleco bom", "https://x.com/blog/post", 5, 1000, 80),
        row("jaleco top", "https://x.com/top", 1, 100, 40),
      ]),
    );
  });

  it("weights CTR by impressions, drops brand queries and never goes negative", async () => {
    const result = await report();

    const at5 = result.points[4];
    expect(at5?.impressions).toBe(2000);
    expect(at5?.ctr).toBeCloseTo(90 / 2000);
    expect(result.summary.queries).toBe(4);

    const page = result.underperformers.find((u) => u.url.endsWith("/a"));
    expect(page?.impressions).toBe(1000);
    expect(page?.ctr).toBeCloseTo(0.01);
    expect(page?.lostClicks).toBeCloseTo(1000 * (0.063 - 0.01));
    // Better than expected, so absent; brand page never counted.
    expect(result.underperformers.map((u) => u.url)).toEqual([
      "https://x.com/a",
    ]);
    for (const u of result.underperformers)
      expect(u.lostClicks).toBeGreaterThanOrEqual(0);
  });

  it("labels non-commercial pages instead of hiding them", async () => {
    vi.mocked(GscService.getPerformance).mockResolvedValue(
      performance([row("jaleco dicas", "https://x.com/blog/post", 5, 1000, 5)]),
    );
    const result = await report();
    expect(result.underperformers[0]?.nonCommercial).toBe(true);
  });
});
