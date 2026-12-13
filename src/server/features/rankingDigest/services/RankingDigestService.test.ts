import { beforeEach, describe, expect, it, vi } from "vitest";
import { RankingDigestService } from "@/server/features/rankingDigest/services/RankingDigestService";

const { getConfigById, getCompletedRuns, getSnapshots } = vi.hoisted(() => ({
  getConfigById: vi.fn(),
  getCompletedRuns: vi.fn(),
  getSnapshots: vi.fn(),
}));

vi.mock(
  "@/server/features/rank-tracking/repositories/RankTrackingRepository",
  () => ({ RankTrackingRepository: { getConfigById } }),
);
vi.mock(
  "@/server/features/rankingDigest/repositories/RankingDigestRepository",
  () => ({ RankingDigestRepository: { getCompletedRuns, getSnapshots } }),
);

const run = (id: string, startedAt: string, checked = 2) => ({
  id,
  startedAt,
  keywordsTotal: 2,
  keywordsChecked: checked,
});
const input = {
  projectId: "p1",
  configId: "c1",
  device: "desktop" as const,
  period: "daily" as const,
};

beforeEach(() => {
  getConfigById.mockResolvedValue({ id: "c1", devices: "both" });
  getSnapshots.mockResolvedValue([
    { runId: "r2", keyword: "a", position: 12, url: "/p" },
    { runId: "r1", keyword: "a", position: 7, url: "/p" },
  ]);
});

describe("RankingDigestService.getMovements", () => {
  it("compares the last two runs on distinct days, skipping same-day and partial runs", async () => {
    getCompletedRuns.mockResolvedValue([
      run("r1", "2026-12-13 10:00:00"),
      run("r1b", "2026-12-13 06:00:00"),
      run("r1c", "2026-12-12 12:00:00", 1),
      run("r2", "2026-12-12 10:00:00"),
    ]);
    const result = await RankingDigestService.getMovements("p1", input);
    expect(getSnapshots).toHaveBeenCalledWith({
      runIds: ["r1", "r2"],
      device: "desktop",
    });
    expect(result).toMatchObject({ status: "ok", counts: { improved: 1 } });
  });

  it("weekly needs a run at least 7 days older", async () => {
    getCompletedRuns.mockResolvedValue([
      run("r1", "2026-12-13 10:00:00"),
      run("r3", "2026-12-12 10:00:00"),
    ]);
    const result = await RankingDigestService.getMovements("p1", {
      ...input,
      period: "weekly",
    });
    expect(result).toEqual({ status: "insufficient_data" });
  });

  it("rejects a config from another project", async () => {
    getConfigById.mockResolvedValue(null);
    await expect(
      RankingDigestService.getMovements("other", input),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(getConfigById).toHaveBeenCalledWith({
      configId: "c1",
      projectId: "other",
    });
  });
});
