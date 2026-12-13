import { beforeEach, describe, expect, it, vi } from "vitest";
import { SearchOverviewService } from "./SearchOverviewService";
import { GscNotConnectedError } from "@/server/lib/gscErrors";

const repo = vi.hoisted(() => ({
  listAiObservations: vi.fn(),
  listAiSources: vi.fn(),
  listRankRuns: vi.fn(),
  listRankSnapshots: vi.fn(),
  getBacklinkSnapshotAt: vi.fn(),
}));
const { getPerformance, getOrganicOverview } = vi.hoisted(() => ({
  getPerformance: vi.fn(),
  getOrganicOverview: vi.fn(),
}));

vi.mock(
  "@/server/features/searchOverview/repositories/SearchOverviewRepository",
  () => ({ SearchOverviewRepository: repo }),
);
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getPerformance },
}));
vi.mock("@/server/features/ga4/services/Ga4OrganicOverviewService", () => ({
  Ga4OrganicOverviewService: { getOrganicOverview },
}));

const filters = { startDate: "2026-12-01", endDate: "2026-12-07" };

beforeEach(() => {
  repo.listAiObservations.mockResolvedValue([]);
  repo.listAiSources.mockResolvedValue([]);
  repo.listRankRuns.mockResolvedValue([]);
  repo.listRankSnapshots.mockResolvedValue([]);
  repo.getBacklinkSnapshotAt.mockResolvedValue(null);
  getPerformance.mockResolvedValue({ rows: [] });
  getOrganicOverview.mockResolvedValue({ current: null, previous: null });
});

describe("SearchOverviewService.getOverview", () => {
  it("restricts every source to the Brazil market", async () => {
    await SearchOverviewService.getOverview({
      projectId: "p",
      filters: { ...filters, device: "mobile" },
    });
    expect(getPerformance).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [
          { dimension: "country", operator: "equals", expression: "bra" },
          { dimension: "device", operator: "equals", expression: "MOBILE" },
        ],
      }),
    );
    expect(repo.listAiObservations).toHaveBeenCalledWith(
      expect.objectContaining({ locationCode: 2076 }),
    );
    expect(repo.listRankRuns).toHaveBeenCalledWith(
      expect.objectContaining({ locationCode: 2076 }),
    );
  });

  it("computes the previous equal-length period and reports missing data", async () => {
    const result = await SearchOverviewService.getOverview({
      projectId: "p",
      filters,
    });
    expect(result.period).toMatchObject({
      previousStartDate: "2026-11-24",
      previousEndDate: "2026-11-30",
    });
    const visibility = result.cards.find((c) => c.key === "ai_visibility");
    expect(visibility).toMatchObject({ value: null, change: null });
    expect(visibility?.coverage.status).toBe("missing");
  });

  it("gives no change when the previous period has no base", async () => {
    repo.listAiObservations.mockResolvedValue([
      {
        observationId: "a",
        engine: "chatgpt",
        status: "completed",
        hasAnswer: 1,
        createdAt: "2026-12-03T10:00:00.000Z",
        locationCode: 2076,
        languageCode: "pt",
        mentioned: true,
        cited: true,
      },
    ]);
    getPerformance.mockResolvedValue({
      rows: [{ keys: ["bra"], clicks: 5, impressions: 50, position: 3 }],
    });
    const result = await SearchOverviewService.getOverview({
      projectId: "p",
      filters,
    });
    const byKey = Object.fromEntries(result.cards.map((c) => [c.key, c]));
    expect(byKey.ai_visibility).toMatchObject({
      value: 100,
      previous: null,
      change: null,
    });
    expect(byKey.gsc_clicks).toMatchObject({ value: 5, measure: "clicks" });
    expect(byKey.monitored_position?.source).toBe("rank_tracking");
    expect(byKey.gsc_average_position?.source).toBe("google_search_console");
  });

  it("marks unconnected or failing sources without failing the overview", async () => {
    getPerformance.mockRejectedValue(new GscNotConnectedError("p"));
    getOrganicOverview.mockRejectedValue(new Error("boom"));
    const result = await SearchOverviewService.getOverview({
      projectId: "p",
      filters,
    });
    const byKey = Object.fromEntries(result.cards.map((c) => [c.key, c]));
    expect(byKey.gsc_clicks?.coverage.status).toBe("not_connected");
    expect(byKey.ga4_organic_sessions?.coverage.status).toBe("error");
  });
});
