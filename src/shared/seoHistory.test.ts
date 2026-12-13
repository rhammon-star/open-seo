import { describe, expect, it } from "vitest";
import { buildCoverage } from "@/shared/seoHistory";

describe("buildCoverage", () => {
  it("reporta lacunas e período anterior à coleta sem preencher zeros", () => {
    const coverage = buildCoverage(["2026-03-05", "2026-03-06", "2026-03-10"], {
      startDate: "2026-03-01",
      endDate: "2026-03-10",
    });
    expect(coverage).toMatchObject({
      firstDate: "2026-03-05",
      lastDate: "2026-03-10",
      daysWithData: 3,
      daysInRange: 10,
      daysBeforeFirstData: 4,
      gaps: [{ from: "2026-03-07", to: "2026-03-09", days: 3 }],
    });
  });
});
