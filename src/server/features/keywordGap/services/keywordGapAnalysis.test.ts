import { describe, expect, it } from "vitest";
import {
  analyzeKeywordGap,
  type DomainKeywordDataset,
  type DomainKeywordEntry,
} from "@/server/features/keywordGap/services/keywordGapAnalysis";

function entry(keyword: string, position: number): DomainKeywordEntry {
  return {
    keyword,
    position,
    url: `https://x.com/${keyword}`,
    searchVolume: 100,
    cpc: null,
    keywordDifficulty: null,
    source: "dataforseo_ranked_keywords",
  };
}

function dataset(
  domain: string,
  isTarget: boolean,
  sampleStatus: DomainKeywordDataset["sampleStatus"],
  keywords: DomainKeywordEntry[],
): DomainKeywordDataset {
  return {
    domain,
    isTarget,
    sampleStatus,
    totalAvailableCount: null,
    keywords,
  };
}

function run(datasets: DomainKeywordDataset[], competitorDomains: string[]) {
  return analyzeKeywordGap({
    projectId: "p",
    targetDomain: "me.com",
    competitorDomains,
    savedCompetitors: [],
    locationCode: 2076,
    languageCode: "pt",
    device: "all",
    minWeakDelta: 5,
    gapFilter: "all",
    limit: 100,
    datasets,
  });
}

describe("analyzeKeywordGap", () => {
  const rivals = ["a.com", "b.com"];

  it("classifies exclusive, shared, weak and missing across two rivals", () => {
    const report = run(
      [
        dataset("me.com", true, "complete", [
          entry("solo", 3),
          entry("perto", 4),
          entry("longe", 20),
        ]),
        dataset("a.com", false, "complete", [
          entry("perto", 2),
          entry("longe", 5),
          entry("falta", 1),
        ]),
        dataset("b.com", false, "partial", [entry("falta", 9)]),
      ],
      rivals,
    );
    const byKeyword = Object.fromEntries(
      report.items.map((i) => [i.keyword, i.category]),
    );
    expect(byKeyword).toEqual({
      solo: "exclusive",
      perto: "shared",
      longe: "weak",
      falta: "missing",
    });
  });

  it("separates proven absence from an incomplete sample", () => {
    const complete = run(
      [
        dataset("me.com", true, "complete", []),
        dataset("a.com", false, "complete", [entry("falta", 1)]),
        dataset("b.com", false, "complete", []),
      ],
      rivals,
    );
    expect(complete.items[0]?.absenceCertainty).toBe("proven_absent");

    const partial = run(
      [
        dataset("me.com", true, "partial", []),
        dataset("a.com", false, "complete", [entry("falta", 1)]),
        dataset("b.com", false, "complete", []),
      ],
      rivals,
    );
    expect(partial.items[0]?.absenceCertainty).toBe("incomplete_sample");
  });

  it("returns no rows with fewer than two rivals", () => {
    const report = run(
      [
        dataset("me.com", true, "complete", [entry("x", 1)]),
        dataset("a.com", false, "complete", [entry("x", 2)]),
      ],
      ["a.com"],
    );
    expect(report.hasMinimumCompetitors).toBe(false);
    expect(report.items).toEqual([]);
  });
});
