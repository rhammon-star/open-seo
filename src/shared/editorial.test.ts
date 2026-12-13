import { describe, expect, it } from "vitest";
import { findDuplicates, suggestPublishWindow } from "@/shared/editorial";

const year = (peakMonth: number | null) =>
  Array.from({ length: 12 }, (_, i) => ({
    year: 2025,
    month: i + 1,
    searchVolume: i + 1 === peakMonth ? 3000 : 1000,
  }));

describe("suggestPublishWindow", () => {
  it("suggests the month before the next peak", () => {
    expect(suggestPublishWindow(year(3), "2026-12-13")).toEqual({
      date: "2027-02-01",
      peakMonth: 3,
    });
  });

  it("returns null without seasonality, so topics still schedule freely", () => {
    expect(suggestPublishWindow([], "2026-12-13")).toBeNull();
    expect(suggestPublishWindow(year(null), "2026-12-13")).toBeNull();
  });
});

describe("findDuplicates", () => {
  it("matches the same topic written differently or the same target URL", () => {
    const scheduled = [
      { savedKeywordId: "a", keyword: "Jaleco Médico", targetUrl: null },
      {
        savedKeywordId: "b",
        keyword: "outro tema",
        targetUrl: "https://www.site.com/blog/jaleco/",
      },
      { savedKeywordId: "c", keyword: "scrub", targetUrl: null },
    ];
    const found = findDuplicates(
      {
        savedKeywordId: "x",
        keyword: "jaleco medico",
        targetUrl: "https://site.com/blog/jaleco",
      },
      scheduled,
    );
    expect(found.map((d) => d.savedKeywordId)).toEqual(["a", "b"]);
  });
});
