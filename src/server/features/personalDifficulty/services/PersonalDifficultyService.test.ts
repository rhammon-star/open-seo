import { beforeEach, describe, expect, it, vi } from "vitest";
import { PersonalDifficultyService } from "@/server/features/personalDifficulty/services/PersonalDifficultyService";
import { GscNotConnectedError } from "@/server/lib/gscErrors";

const {
  getLatestRankPositionForKeyword,
  getLatestBacklinkSnapshot,
  getLatestAuditPagesForDomain,
  getSavedKeywordDifficulty,
  getCachedSerpItems,
  getCachedBacklinksProfile,
  getPerformance,
} = vi.hoisted(() => ({
  getLatestRankPositionForKeyword: vi.fn(),
  getLatestBacklinkSnapshot: vi.fn(),
  getLatestAuditPagesForDomain: vi.fn(),
  getSavedKeywordDifficulty: vi.fn(),
  getCachedSerpItems: vi.fn(),
  getCachedBacklinksProfile: vi.fn(),
  getPerformance: vi.fn(),
}));

vi.mock(
  "@/server/features/personalDifficulty/repositories/PersonalDifficultyRepository",
  () => ({
    PersonalDifficultyRepository: {
      getLatestRankPositionForKeyword,
      getLatestBacklinkSnapshot,
      getLatestAuditPagesForDomain,
      getSavedKeywordDifficulty,
      getCachedSerpItems,
      getCachedBacklinksProfile,
    },
  }),
);

vi.mock("@/server/features/gsc/services/GscService", async () => {
  const { GscNotConnectedError: MockNotConnected } =
    await import("@/server/lib/gscErrors");
  return {
    GscService: { getPerformance },
    GscNotConnectedError: MockNotConnected,
    isExpectedGrantFailure: () => false,
  };
});

const PROJECT_CONTEXT = {
  organizationId: "org-jaleca",
  projectId: "11111111-1111-4111-8111-111111111111",
  project: {
    domain: "jaleca.com.br",
    locationCode: 2076,
    languageCode: "pt",
  },
};

const SERP_ITEMS = [
  {
    rank: 1,
    title: "Jaleco Feminino",
    url: "https://grandemarca.com.br/jaleco-feminino",
    domain: "grandemarca.com.br",
    description: "Jaleco feminino profissional",
    referringDomains: 150,
    backlinks: 900,
  },
  {
    rank: 2,
    title: "Jaleco Feminino Branco",
    url: "https://jaleca.com.br/jaleco-feminino",
    domain: "jaleca.com.br",
    description: "Jaleco feminino acinturado",
    referringDomains: 65,
    backlinks: 420,
  },
  {
    rank: 3,
    title: "Jaleco Médico Feminino",
    url: "https://outro.com.br/jaleco",
    domain: "outro.com.br",
    description: "Moda branca",
    referringDomains: 90,
    backlinks: 510,
  },
];

describe("PersonalDifficultyService", () => {
  beforeEach(() => {
    getLatestRankPositionForKeyword.mockResolvedValue(null);
    getLatestBacklinkSnapshot.mockResolvedValue(null);
    getLatestAuditPagesForDomain.mockResolvedValue([
      {
        url: "https://jaleca.com.br/jaleco-feminino",
        title: "Jaleco Feminino | Jaleca",
        metaDescription: "Jaleco feminino",
      },
    ]);
    getSavedKeywordDifficulty.mockResolvedValue(44);
    getCachedSerpItems.mockResolvedValue([]);
    getCachedBacklinksProfile.mockImplementation(
      async (input: { domain: string }) => {
        if (input.domain === "jaleca.com.br") {
          return {
            referringDomains: 65,
            backlinks: 420,
            source: "Perfil de backlinks em cache",
          };
        }
        if (input.domain === "novaloja.com.br") {
          return {
            referringDomains: 3,
            backlinks: 10,
            source: "Perfil de backlinks em cache",
          };
        }
        return null;
      },
    );
    getPerformance.mockRejectedValue(new GscNotConnectedError("proj-1"));
  });

  it("compares two domains for the same keyword without leaking project audit/GSC to the compared domain", async () => {
    const result = await PersonalDifficultyService.compareDomainsForKeyword({
      context: PROJECT_CONTEXT,
      keyword: "jaleco feminino",
      comparisonDomain: "novaloja.com.br",
      generalKd: 44,
      serpItems: SERP_ITEMS,
    });

    expect(result.generalKd).toBe(44);
    expect(result.primary.targetDomain).toBe("jaleca.com.br");
    expect(result.comparison.targetDomain).toBe("novaloja.com.br");
    expect(result.primary.available).toBe(true);
    expect(result.comparison.available).toBe(true);
    expect(result.primary.personalizedDifficulty).toBeLessThan(
      result.comparison.personalizedDifficulty ?? 100,
    );
    expect(result.delta).toBeLessThan(0);

    // Project audit & GSC were only fetched for the project domain, never for the compared domain
    expect(getLatestAuditPagesForDomain).toHaveBeenCalledTimes(1);
    expect(getPerformance).toHaveBeenCalledTimes(2);
  });
});
