import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { describe, expect, it, vi } from "vitest";
import { CountriesTable } from "./Countries";

describe("CountriesTable", () => {
  it("renders total row, GSC average position, and null vs zero distinction in google mode", () => {
    const html = renderToStaticMarkup(
      createElement(CountriesTable, {
        countries: [
          {
            country: "bra",
            clicks: 300,
            impressions: 1000,
            ctr: 30,
            averagePosition: 4.2,
          },
          {
            country: "prt",
            clicks: 0,
            impressions: 0,
            ctr: null,
            averagePosition: null,
          },
        ],
        selected: new Set(["bra"]),
        onSelectedChange: vi.fn(),
      }),
    );

    const $ = load(html);
    expect($("th").last().text()).toContain("Posição média (GSC)");

    const totalRow = $("tbody tr[data-row='total']");
    expect(totalRow.text()).toContain("Todos os países");
    expect(totalRow.find("td").eq(2).text()).toBe("300");
    expect(totalRow.find("td").eq(3).text()).toBe("100%");
    expect(totalRow.find("td").eq(4).text()).toBe("4,2");

    const brRow = $("tbody tr").eq(1);
    expect(brRow.attr("aria-selected")).toBe("true");
    expect(brRow.text()).toContain("BR");
    expect(brRow.find("td").eq(2).text()).toBe("300");

    const ptRow = $("tbody tr").eq(2);
    expect(ptRow.attr("aria-selected")).toBe("false");
    expect(ptRow.find("td").eq(2).text()).toBe("0");
    expect(ptRow.find("td").eq(4).text()).toBe("—");
  });

  it("renders AI markets with total visibility and distinguishes null visibility from zero", () => {
    const html = renderToStaticMarkup(
      createElement(CountriesTable, {
        mode: "ai",
        countries: [],
        aiMarkets: [
          {
            locationCode: 2076,
            languageCode: "pt",
            answers: 100,
            mentions: 41,
            visibility: 41,
          },
          {
            locationCode: 2620,
            languageCode: "pt",
            answers: 0,
            mentions: 0,
            visibility: null,
          },
        ],
        selected: new Set(["2076"]),
        onSelectedChange: vi.fn(),
      }),
    );

    const $ = load(html);
    const totalRow = $("tbody tr[data-row='total']");
    expect(totalRow.find("td").eq(2).text()).toBe("41%");
    expect(totalRow.find("td").eq(3).text()).toBe("41");

    const ptRow = $("tbody tr").eq(2);
    expect(ptRow.text()).toContain("PT");
    expect(ptRow.find("td").eq(2).text()).toBe("—");
    expect(ptRow.find("td").eq(3).text()).toBe("0");
  });
});
