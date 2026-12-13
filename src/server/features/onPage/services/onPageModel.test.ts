import { describe, expect, it } from "vitest";
import { buildRecommendations } from "@/server/features/onPage/services/onPageModel";

const serp = (
  rank: number,
  title: string,
  referringDomains: number | null,
) => ({
  rank,
  title,
  url: `https://c${rank}.com.br/p`,
  domain: `c${rank}.com.br`,
  description: "",
  referringDomains,
  backlinks: null,
});

describe("buildRecommendations", () => {
  it("flags a title missing the term and cites the top-10 reference", () => {
    const recs = buildRecommendations({
      keyword: "jaleco feminino",
      targetDomain: "jaleca.com.br",
      page: {
        title: "Loja",
        h1Count: 1,
        wordCount: 500,
        internalLinkCount: 10,
      },
      serpItems: [serp(2, "Jaleco feminino premium", 40)],
      ownBacklinks: { referringDomains: 5, backlinks: null },
    });
    const title = recs.find((r) => r.signal === "title");
    expect(title).toMatchObject({
      status: "gap",
      referenceRank: 2,
      referenceUrl: "https://c2.com.br/p",
    });
    expect(recs.find((r) => r.signal === "backlinks")?.status).toBe("gap");
    expect(recs.find((r) => r.signal === "content")?.coverageLimit).toMatch(
      /não foram coletados/,
    );
  });

  it("does not invent comparisons without a cached SERP", () => {
    const recs = buildRecommendations({
      keyword: "jaleco",
      targetDomain: "jaleca.com.br",
      page: {
        title: "Jaleco",
        h1Count: 1,
        wordCount: 500,
        internalLinkCount: 10,
      },
      serpItems: [],
      ownBacklinks: null,
    });
    expect(recs.find((r) => r.signal === "title")?.status).toBe("unknown");
    expect(recs.find((r) => r.signal === "backlinks")?.status).toBe("unknown");
  });
});
