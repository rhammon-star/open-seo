import { describe, expect, it, vi } from "vitest";
import { searchOverviewInputSchema } from "@/types/schemas/searchOverview";

vi.mock("@/serverFunctions/middleware", () => ({ requireProjectContext: [] }));

describe("searchOverviewInputSchema", () => {
  const base = {
    projectId: "11111111-1111-4111-8111-111111111111",
    startDate: "2026-12-01",
    endDate: "2026-12-07",
  };
  it("accepts a valid period and rejects inverted or oversized ones", () => {
    expect(searchOverviewInputSchema.safeParse(base).success).toBe(true);
    expect(
      searchOverviewInputSchema.safeParse({ ...base, endDate: "2026-11-01" })
        .success,
    ).toBe(false);
    expect(
      searchOverviewInputSchema.safeParse({ ...base, startDate: "2024-01-01" })
        .success,
    ).toBe(false);
  });
});
