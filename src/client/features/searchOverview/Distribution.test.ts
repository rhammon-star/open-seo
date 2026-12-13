import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { describe, expect, it, vi } from "vitest";
import {
  DistributionCitedSources,
  DistributionDonut,
  DistributionSerpFeatures,
} from "./Distribution";

describe("DistributionDonut", () => {
  it("excludes out-of-depth bands and notChecked from exclusive shares without turning them into zeros", () => {
    const html = renderToStaticMarkup(
      createElement(DistributionDonut, {
        serpDepth: 20,
        snapshot: {
          asOf: "2026-12-01",
          bands: {
            top3: 10,
            top4to10: 20,
            top11to20: 10,
            top21to50: 0,
            top51to100: 0,
            notFound: 10,
            notChecked: 5,
          },
        },
      }),
    );

    const $ = load(html);
    const rows = $("tbody tr");
    expect(rows).toHaveLength(6);

    // Total tracked within depth = 10 + 20 + 10 + 10 = 50 (notChecked=5 excluded)
    expect(rows.eq(0).find("td").eq(2).text()).toBe("20%");
    expect(rows.eq(1).find("td").eq(2).text()).toBe("40%");

    // 21–50 and 51–100 are beyond serpDepth=20: rendered as "—", never "0"
    expect(rows.eq(3).text()).toContain("21–50");
    expect(rows.eq(3).find("td").eq(1).text()).toBe("—");
    expect(rows.eq(3).find("td").eq(2).text()).toBe("—");
    expect(rows.eq(4).find("td").eq(1).text()).toBe("—");

    const disabledLegendButtons = $("button[disabled]");
    expect(disabledLegendButtons).toHaveLength(2);
    expect(html).toContain("Sem leitura na coleta: 5 palavras");
  });

  it("recalculates exclusive percentages when panel hides classes via hiddenKeys", () => {
    const html = renderToStaticMarkup(
      createElement(DistributionDonut, {
        hiddenKeys: new Set(["notFound"]),
        snapshot: {
          asOf: "2026-12-01",
          bands: {
            top3: 10,
            top4to10: 30,
            top11to20: 0,
            over20: 0,
            notFound: 60,
            notChecked: 0,
          },
        },
      }),
    );

    const $ = load(html);
    const rows = $("tbody tr");
    // Visible total = 10 + 30 = 40 (notFound hidden)
    expect(rows.eq(0).find("td").eq(2).text()).toBe("25%");
    expect(rows.eq(1).find("td").eq(2).text()).toBe("75%");
    expect(rows.eq(4).find("td").eq(2).text()).toBe("—");
  });
});

describe("DistributionSerpFeatures", () => {
  it("renders overlapping SERP features as independent series and preserves null vs zero", () => {
    const html = renderToStaticMarkup(
      createElement(DistributionSerpFeatures, {
        features: [
          {
            key: "ai_overview",
            label: "Visão geral criada por IA",
            count: 15,
            totalKeywords: 50,
          },
          {
            key: "featured_snippet",
            label: "Outros recursos de SERP",
            count: null,
            totalKeywords: 50,
          },
        ],
      }),
    );

    const $ = load(html);
    const rows = $("tbody tr");
    expect(rows.eq(0).find("td").eq(1).text()).toBe("15");
    expect(rows.eq(0).find("td").eq(2).text()).toBe("30%");
    expect(rows.eq(1).find("td").eq(1).text()).toBe("—");
    expect(rows.eq(1).find("td").eq(2).text()).toBe("—");
  });
});

describe("DistributionCitedSources", () => {
  it("marks selected domain and displays distinct URL count", () => {
    const html = renderToStaticMarkup(
      createElement(DistributionCitedSources, {
        selectedDomain: "jaleca.com.br",
        onSelectDomain: vi.fn(),
        sources: {
          distinctUrls: 42,
          domains: [
            { domain: "jaleca.com.br", urls: 12, citations: 321 },
            { domain: "mercadolivre.com.br", urls: 8, citations: 86 },
          ],
        },
      }),
    );

    const $ = load(html);
    expect(html).toContain("42 URLs distintas");
    expect($("tbody tr").eq(0).attr("aria-selected")).toBe("true");
    expect($("tbody tr").eq(1).attr("aria-selected")).toBe("false");
  });
});
