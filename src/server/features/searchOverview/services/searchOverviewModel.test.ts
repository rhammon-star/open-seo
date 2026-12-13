import { describe, expect, it } from "vitest";
import {
  gscCountries,
  summarizeAi,
  summarizeGsc,
  summarizeRank,
  type AiObservationRow,
} from "./searchOverviewModel";

function obs(over: Partial<AiObservationRow> = {}): AiObservationRow {
  return {
    observationId: "o1",
    engine: "chatgpt",
    status: "completed",
    hasAnswer: 1,
    createdAt: "2026-12-10T10:00:00.000Z",
    locationCode: 2076,
    languageCode: "pt",
    mentioned: false,
    cited: false,
    ...over,
  };
}

describe("summarizeAi", () => {
  it("visibility counts only valid answers; failures are not absences", () => {
    const result = summarizeAi(
      [
        obs({ observationId: "a", mentioned: true }),
        obs({ observationId: "b" }),
        obs({ observationId: "c", status: "failed", hasAnswer: 0 }),
        obs({ observationId: "d", hasAnswer: 0 }),
      ],
      [],
    );
    expect(result.answers).toBe(2);
    expect(result.visibility).toBe(50);
    expect(result.expected).toBe(4);
  });

  it("counts duplicate URLs once and reports mentions per engine", () => {
    const result = summarizeAi(
      [
        obs({ observationId: "a", mentioned: true }),
        obs({ observationId: "b", engine: "gemini", mentioned: true }),
        obs({ observationId: "x", status: "failed", hasAnswer: 0 }),
      ],
      [
        {
          observationId: "a",
          url: "https://j.com/p/?utm_source=x#top",
          domain: "www.j.com",
        },
        { observationId: "a", url: "https://j.com/p", domain: "j.com" },
        { observationId: "b", url: "https://J.com/p", domain: "j.com" },
        { observationId: "x", url: "https://other.com/z", domain: "other.com" },
      ],
    );
    expect(result.distinctUrls).toBe(1);
    expect(result.domains).toEqual([
      { domain: "j.com", urls: 1, citations: 2 },
    ]);
    expect(result.engines.map((e) => [e.engine, e.mentions])).toEqual([
      ["chatgpt", 1],
      ["gemini", 1],
    ]);
  });

  it("separates markets and returns null visibility without data", () => {
    const result = summarizeAi(
      [
        obs({ observationId: "a", mentioned: true }),
        obs({ observationId: "b", locationCode: 2620, mentioned: false }),
      ],
      [],
    );
    expect(result.markets.map((m) => [m.locationCode, m.visibility])).toEqual([
      [2076, 100],
      [2620, 0],
    ]);
    expect(summarizeAi([], []).visibility).toBeNull();
  });
});

const run = (runId: string, startedAt: string, keywordsTotal = 3) => ({
  runId,
  configId: "c1",
  startedAt,
  keywordsTotal,
});
const snap = (runId: string, k: string, position: number | null) => ({
  runId,
  trackingKeywordId: k,
  device: "desktop" as const,
  position,
});

describe("summarizeRank", () => {
  it("bands positions, dedupes rows and keeps unchecked apart from not found", () => {
    const result = summarizeRank(
      [run("r1", "2026-12-10 08:00:00")],
      [snap("r1", "a", 2), snap("r1", "a", 2), snap("r1", "b", null)],
    );
    expect(result.snapshot?.bands).toMatchObject({
      top3: 1,
      notFound: 1,
      notChecked: 1,
    });
    expect(result.averagePosition).toBe(2);
  });

  it("keeps only the latest run of the day and has no base when empty", () => {
    const result = summarizeRank(
      [run("r1", "2026-12-10 08:00:00"), run("r2", "2026-12-10 20:00:00")],
      [snap("r1", "a", 1), snap("r2", "a", 15)],
    );
    expect(result.series).toHaveLength(1);
    expect(result.series[0]?.top11to20).toBe(1);
    expect(summarizeRank([], []).snapshot).toBeNull();
  });
});

describe("gsc", () => {
  it("weights position by impressions and merges countries", () => {
    const rows = [
      { keys: ["BRA"], clicks: 10, impressions: 100, position: 2 },
      { keys: ["bra"], clicks: 0, impressions: 100, position: 4 },
      { keys: ["prt"], clicks: 1, impressions: 10, position: 9 },
    ];
    expect(summarizeGsc(rows).averagePosition).toBe(3.3);
    expect(gscCountries(rows).map((c) => [c.country, c.clicks])).toEqual([
      ["bra", 10],
      ["prt", 1],
    ]);
    expect(summarizeGsc([]).averagePosition).toBeNull();
  });
});
