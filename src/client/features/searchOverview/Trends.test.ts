import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { describe, expect, it } from "vitest";
import { TrendsRankBands, TrendsTrafficLines } from "./Trends";
import { aggregateTrafficByGranularity } from "./TrendsTraffic";

describe("TrendsTrafficLines", () => {
  it("distinguishes missing traffic (null) from zero and exposes annotations in accessible table", () => {
    const html = renderToStaticMarkup(
      createElement(TrendsTrafficLines, {
        series: [
          { date: "2026-03-01", organic: 1200, paid: null, branded: 0 },
          { date: "2026-03-02", organic: 1400, paid: 50, branded: 120 },
        ],
        annotations: [
          {
            id: "a1",
            date: "2026-03-02",
            label: "Atualização principal do Google",
            kind: "google_update",
          },
        ],
      }),
    );

    const $ = load(html);
    const firstRow = $("table tbody tr").eq(0).find("td");
    expect(firstRow.eq(1).text()).toBe("1.200");
    expect(firstRow.eq(2).text()).toBe("—");
    expect(firstRow.eq(3).text()).toBe("0");

    const secondRow = $("table tbody tr").eq(1).find("td");
    expect(secondRow.eq(4).text()).toContain("Atualização principal do Google");
    expect($("ul[aria-label='Anotações no período']").text()).toContain(
      "Atualização principal do Google",
    );
  });

  it("sums daily traffic per month while keeping all-null months as null", () => {
    const monthly = aggregateTrafficByGranularity(
      [
        { date: "2026-02-01", organic: 100, paid: null, branded: 10 },
        { date: "2026-02-15", organic: 250, paid: null, branded: 0 },
      ],
      "month",
    );

    expect(monthly).toEqual([
      { date: "2026-02", organic: 350, paid: null, branded: 10 },
    ]);
  });
});

describe("TrendsRankBands", () => {
  it("respects serpDepth, keeps overlapping SERP features independent, and uses latest reading per month", () => {
    const html = renderToStaticMarkup(
      createElement(TrendsRankBands, {
        serpDepth: 20,
        granularity: "month",
        series: [
          {
            date: "2026-03-05",
            top3: 5,
            top4to10: 10,
            top11to20: 4,
            top21to50: 0,
            top51to100: 0,
            notChecked: 3,
          },
          {
            date: "2026-03-20",
            top3: 8,
            top4to10: 12,
            top11to20: 6,
            top21to50: 0,
            top51to100: 0,
            notChecked: 2,
          },
        ],
        serpFeaturesSeries: [
          { date: "2026-03-20", aiOverview: 7, serpFeatures: 11 },
        ],
      }),
    );

    const $ = load(html);
    const cells = $("table tbody tr").eq(0).find("td");
    // Latest reading in March (2026-03-20): top3=8, 4-10=12, 11-20=6
    expect(cells.eq(1).text()).toBe("8");
    expect(cells.eq(2).text()).toBe("12");
    expect(cells.eq(3).text()).toBe("6");
    // 21-50 and 51-100 are outside serpDepth=20 -> "—" (never 0)
    expect(cells.eq(4).text()).toBe("—");
    expect(cells.eq(5).text()).toBe("—");
    // notChecked, AI Overview, SERP features
    expect(cells.eq(6).text()).toBe("2");
    expect(cells.eq(7).text()).toBe("7");
    expect(cells.eq(8).text()).toBe("11");
  });

  it("shows honest empty state when switched to paid mode without paid series", () => {
    const html = renderToStaticMarkup(
      createElement(TrendsRankBands, {
        mode: "paid",
        series: [
          { date: "2026-03-01", top3: 4, top4to10: 9, top11to20: 3 },
        ],
      }),
    );

    expect(html).toContain("Sem dados de palavras-chave pagas no período.");
  });
});
