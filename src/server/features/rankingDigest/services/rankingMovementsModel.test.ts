import { describe, expect, it } from "vitest";
import { computeRankingMovements } from "@/server/features/rankingDigest/services/rankingMovementsModel";

const obs = (keyword: string, position: number | null, url: string | null) => ({
  keyword,
  position,
  url,
});

describe("computeRankingMovements", () => {
  it("keeps opposite movements of one URL apart", () => {
    const result = computeRankingMovements(
      [obs("a", 12, "/p"), obs("b", 3, "/p")],
      [obs("a", 7, "/p"), obs("b", 9, "/p")],
    );
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]).toMatchObject({
      url: "/p",
      positionsGained: 5,
      positionsLost: 6,
    });
  });

  it("separates range entry/exit, URL change and first observation", () => {
    const result = computeRankingMovements(
      [
        obs("in", null, null),
        obs("out", 4, "/o"),
        obs("swap", 5, "/x"),
        obs("gone", 8, "/g"),
      ],
      [
        obs("in", 15, "/i"),
        obs("out", null, null),
        obs("swap", 5, "/y"),
        obs("new", 2, "/n"),
      ],
    );
    expect(result.counts).toMatchObject({
      entered: 1,
      left: 1,
      urlChanged: 1,
      firstObservation: 1,
      declined: 0,
    });
    // Missing row in the current run (failed check) is never a drop.
    expect(result.notChecked).toBe(1);
  });
});
