import { describe, expect, it, vi } from "vitest";
import { GscService } from "@/server/features/gsc/services/GscService";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import { ContentDecayService } from "./contentDecayService";

vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getPerformance: vi.fn() },
}));

const TODAY = new Date("2026-12-15T12:00:00Z");
const END = Date.parse("2026-12-12");
const DAY_MS = 86_400_000;
const date = (daysAgo: number) =>
  new Date(END - daysAgo * DAY_MS).toISOString().slice(0, 10);

/** One row a day for a page: days 0-89 are now, 90-179 are before. */
function days(
  page: string,
  range: [number, number],
  clicks: (daysAgo: number) => number,
  impressions: number,
  position: number,
): GscSearchAnalyticsRow[] {
  const rows: GscSearchAnalyticsRow[] = [];
  for (let d = range[0]; d <= range[1]; d++)
    rows.push({
      keys: [date(d), page],
      clicks: clicks(d),
      impressions,
      ctr: clicks(d) / impressions,
      position,
    });
  return rows;
}

const queryRow = (
  page: string,
  query: string,
  clicks: number,
): GscSearchAnalyticsRow => ({
  keys: [page, query],
  clicks,
  impressions: 100,
  ctr: 0,
  position: 5,
});

const gscResult = (rows: GscSearchAnalyticsRow[]) =>
  Promise.resolve({
    siteUrl: "sc-domain:x",
    connectedBy: null,
    request: {
      startDate: "",
      endDate: "",
      dimensions: ["page"],
      rowLimit: 1,
      type: "web" as const,
      dataState: "all" as const,
    },
    rows,
  });

function mockGsc(daily: GscSearchAnalyticsRow[]) {
  vi.mocked(GscService.getPerformance).mockImplementation((input) => {
    if (input.dimensions?.includes("date")) return gscResult(daily);
    // page + query rows: only the first matters for the top lost queries.
    const before = (input.endDate ?? "") < date(89);
    return gscResult([queryRow("/a", "perdida", before ? 90 : 10)]);
  });
}

const run = (projectId = "p1") =>
  ContentDecayService.getDecayingPages({ projectId, today: TODAY });

describe("ContentDecayService", () => {
  it("classifies the three causes", async () => {
    mockGsc([
      // Position worse by 3, same impressions.
      ...days("/pos", [90, 179], () => 2, 40, 4),
      ...days("/pos", [0, 89], () => 1, 40, 7),
      // Stable position and impressions, CTR halved.
      ...days("/ctr", [90, 179], () => 2, 40, 4),
      ...days("/ctr", [0, 89], () => 1, 40, 4),
      // Stable position, impressions halved with the same CTR.
      ...days("/demand", [90, 179], () => 2, 40, 4),
      ...days("/demand", [0, 89], () => 1, 20, 4),
    ]);
    // /ctr and /demand have identical click drops; impressions tell them apart.
    const result = await run();
    const cause = Object.fromEntries(result.pages.map((p) => [p.url, p.cause]));
    expect(cause["/pos"]).toBe("lost_position");
    expect(cause["/demand"]).toBe("less_demand");
    expect(cause["/ctr"]).toBe("ctr_dropped");
  });

  it("reports the loss, the start of the drop and the lost queries", async () => {
    // 2/day before; a good start, then 0 from 40 days ago on.
    mockGsc([
      ...days("/a", [90, 179], () => 2, 40, 4),
      ...days("/a", [0, 89], (d) => (d > 40 ? 2 : 0), 40, 4),
    ]);
    const [page] = (await run()).pages;
    expect(page?.clicksLost).toBeGreaterThanOrEqual(20);
    expect(page?.changePercent).toBeLessThanOrEqual(-20);
    expect(page?.startedAt <= date(35)).toBe(true);
    expect(page?.startedAt >= date(48)).toBe(true);
    expect(page?.topLostQueries[0]?.query).toBe("perdida");
  });

  it("ignores a single bad week", async () => {
    mockGsc([
      ...days("/blip", [90, 179], () => 10, 100, 4),
      // Only days 14-20 are low; total drop is under 20%.
      ...days("/blip", [0, 89], (d) => (d >= 14 && d <= 20 ? 0 : 10), 100, 4),
    ]);
    expect((await run()).pages).toEqual([]);
  });

  it("asks Search Console for the project it was given and reports no connection", async () => {
    vi.mocked(GscService.getPerformance).mockRejectedValue(
      new GscNotConnectedError("other"),
    );
    const outcome = await run("other");
    expect(outcome).toMatchObject({ status: "not_connected", pages: [] });
    expect(GscService.getPerformance).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "other" }),
    );
  });
});
