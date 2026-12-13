import { beforeEach, describe, expect, it, vi } from "vitest";
import { SeoHistoryService } from "@/server/features/seoHistory/services/SeoHistoryService";

const { getPerformance, listRankSnapshots, listAuditPageHistory } = vi.hoisted(
  () => ({
    getPerformance: vi.fn(),
    listRankSnapshots: vi.fn(),
    listAuditPageHistory: vi.fn(),
  }),
);

vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getPerformance },
  GscNotConnectedError: class GscNotConnectedError extends Error {},
  isExpectedGrantFailure: () => false,
}));
vi.mock(
  "@/server/features/seoHistory/repositories/SeoHistoryRepository",
  () => ({
    SeoHistoryRepository: { listRankSnapshots, listAuditPageHistory },
  }),
);

describe("SeoHistoryService.getHistory", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-13T12:00:00Z"));
    getPerformance.mockResolvedValue({
      rows: [
        {
          keys: ["2026-12-01"],
          clicks: 3,
          impressions: 40,
          ctr: 0.07,
          position: 8,
        },
        {
          keys: ["2026-12-04"],
          clicks: 5,
          impressions: 60,
          ctr: 0.08,
          position: 7,
        },
      ],
    });
    listRankSnapshots.mockResolvedValue([
      {
        keyword: "jaleco",
        device: "desktop",
        position: 9,
        url: "https://x.com/a",
        checkedAt: "2026-12-04 10:00:00",
      },
      {
        keyword: "jaleco",
        device: "mobile",
        position: 6,
        url: "https://x.com/a/",
        checkedAt: "2026-12-04 10:00:00",
      },
    ]);
    listAuditPageHistory.mockResolvedValue([
      {
        completedAt: "2026-12-02T10:00:00Z",
        statusCode: 200,
        title: "A",
        isIndexable: true,
        wordCount: 300,
      },
    ]);
  });

  it("une as fontes por data real, sem fabricar dias vazios", async () => {
    const result = await SeoHistoryService.getHistory({
      projectId: "p1",
      url: "https://x.com/a",
      term: "jaleco",
      dateRange: "last_28_days",
    });
    expect(result.rows.map((r) => r.date)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-04",
    ]);
    expect(result.rows[2]?.rank?.position).toBe(6);
    expect(result.sources.map((s) => s.status)).toEqual([
      "available",
      "available",
      "available",
    ]);
    expect(result.sources[0]?.coverage?.gaps).toHaveLength(1);
  });

  it("marca ranking e auditoria como requerem filtro sem URL e termo", async () => {
    const result = await SeoHistoryService.getHistory({
      projectId: "p1",
      dateRange: "last_28_days",
    });
    expect(result.sources.map((s) => s.status)).toEqual([
      "available",
      "needs_filter",
      "needs_filter",
    ]);
  });
});
