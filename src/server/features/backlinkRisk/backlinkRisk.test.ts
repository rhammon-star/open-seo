import { describe, expect, it } from "vitest";
import { buildBacklinkRiskReport } from "@/shared/backlinkRisk";

describe("buildBacklinkRiskReport", () => {
  it("trata score ausente como desconhecido e não o conta como saudável", () => {
    const report = buildBacklinkRiskReport({
      domains: [
        { domain: "a.com", spamScore: null, backlinks: 1 },
        { domain: "b.com", spamScore: 10, backlinks: 1 },
      ],
      links: [],
    });
    expect(report.levelCounts.unknown).toBe(1);
    expect(report.coverage.domainsWithScore).toBe(1);
    expect(report.healthPercent).toBe(100);
    expect(report.reviewList).toEqual([]);
  });

  it("lista para revisão por score alto, termo suspeito e âncora repetida", () => {
    const report = buildBacklinkRiskReport({
      domains: [
        { domain: "ruim.com", spamScore: 80, backlinks: 5 },
        { domain: "melhores-casino.net", spamScore: null, backlinks: 1 },
        { domain: "blog.com", spamScore: 5, backlinks: 4 },
      ],
      links: [
        { domainFrom: "blog.com", anchor: "jaleca dólmã barato", spamScore: 5 },
        { domainFrom: "blog.com", anchor: "jaleca dólmã barato", spamScore: 5 },
        { domainFrom: "blog.com", anchor: "jaleca dólmã barato", spamScore: 5 },
      ],
    });
    expect(report.reviewList.map((item) => item.domain)).toEqual(
      expect.arrayContaining(["ruim.com", "melhores-casino.net", "blog.com"]),
    );
    expect(report.reviewList[0]?.domain).not.toBe("melhores-casino.net");
    expect(
      report.reviewList.find((item) => item.domain === "blog.com")?.reasons,
    ).toEqual(["repeated_anchor"]);
  });

  it("devolve saúde nula quando nenhum domínio tem score", () => {
    const report = buildBacklinkRiskReport({
      domains: [{ domain: "a.com", spamScore: null, backlinks: null }],
      links: [],
    });
    expect(report.healthPercent).toBeNull();
  });
});
