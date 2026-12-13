import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { describe, expect, it, vi } from "vitest";
import {
  dashboardSearchSchema,
  mergeDashboardSearch,
} from "@/types/schemas/dashboard";
import {
  searchOverviewInputSchema,
  type SearchOverview,
  type SearchOverviewIndicator,
} from "@/types/schemas/searchOverview";
import { SearchOverviewCountryCompare } from "./SearchOverviewCountryCompare";
import {
  buildSearchOverviewCsv,
  buildSearchOverviewCsvFilename,
} from "./SearchOverviewCsv";
import { SearchOverviewGrowth } from "./SearchOverviewGrowth";
import {
  buildCountryComparison,
  buildGrowthComparison,
  parseCountryParam,
  resolveLocationCodeFilter,
  resolveSearchOverviewPeriod,
} from "./SearchOverviewModel";

function makeCard(
  overrides: Partial<SearchOverviewIndicator> & {
    key: string;
    label: string;
  },
): SearchOverviewIndicator {
  return {
    value: 100,
    previous: 80,
    change: 20,
    unit: "count",
    measure: "count",
    source: "google_search_console",
    asOf: "2026-03-31",
    coverage: { status: "complete", observed: 1, expected: 1, note: null },
    ...overrides,
  };
}

function makeOverview(overrides: Partial<SearchOverview> = {}): SearchOverview {
  return {
    period: {
      startDate: "2026-03-01",
      endDate: "2026-03-31",
      previousStartDate: "2026-01-29",
      previousEndDate: "2026-02-28",
    },
    cards: [
      makeCard({
        key: "ai_visibility",
        label: "Visibilidade em IA",
        value: 41,
        previous: 35,
        change: 6,
        unit: "percent",
        measure: "estimate",
        source: "ai_visibility",
      }),
      makeCard({
        key: "monitored_position",
        label: "Posição monitorada",
        value: 5.2,
        previous: 8.4,
        change: -3.2,
        unit: "position",
        measure: "estimate",
        source: "rank_tracking",
      }),
      makeCard({
        key: "gsc_average_position",
        label: "Posição média no Search Console",
        value: 12.6,
        previous: 11.1,
        change: 1.5,
        unit: "position",
        measure: "estimate",
        source: "google_search_console",
      }),
      makeCard({
        key: "ga4_organic_sessions",
        label: "Sessões orgânicas",
        value: null,
        previous: null,
        change: null,
        measure: "sessions",
        source: "google_analytics",
        asOf: null,
        coverage: {
          status: "not_connected",
          observed: 0,
          expected: null,
          note: "Fonte não conectada ao projeto.",
        },
      }),
    ],
    series: {
      aiVisibility: [
        { date: "2026-02-10", answers: 20, mentions: 6, visibility: 30 },
        { date: "2026-02-20", answers: 30, mentions: 15, visibility: 50 },
      ],
      rankBands: [
        {
          date: "2026-03-10",
          top3: 5,
          top4to10: 9,
          top11to20: 4,
          over20: 2,
          notFound: 1,
          notChecked: 2,
        },
      ],
    },
    snapshots: { positionBands: null, backlinks: null },
    countries: [
      {
        country: "bra",
        clicks: 420,
        impressions: 5000,
        ctr: 8.4,
        averagePosition: 6.2,
      },
      {
        country: "prt",
        clicks: 90,
        impressions: 1200,
        ctr: 7.5,
        averagePosition: 9.8,
      },
    ],
    aiMarkets: [
      {
        locationCode: 2076,
        languageCode: "pt",
        answers: 100,
        mentions: 41,
        visibility: 41,
      },
      {
        locationCode: 2170,
        languageCode: "es",
        answers: 50,
        mentions: 10,
        visibility: 20,
      },
    ],
    aiEngines: [],
    citedSources: {
      distinctUrls: 2,
      domains: [{ domain: "exemplo.com.br", urls: 2, citations: 9 }],
    },
    ...overrides,
  };
}

describe("dashboard search params", () => {
  it("normalizes Portuguese aliases, numeric country codes, email params, and drops invalid values", () => {
    const parsed = dashboardSearchSchema.parse({
      tab: "crescimento",
      source: "ia",
      period: "tempo-total",
      granularity: "meses",
      country: 2076,
      secao: "movimentos",
      periodo: "semanal",
      dispositivo: "celular",
      preferencias: 1,
    });

    expect(parsed).toMatchObject({
      tab: "growth",
      source: "ai",
      period: "all",
      granularity: "month",
      country: "2076",
      secao: "movimentos",
      periodo: "semanal",
      dispositivo: "celular",
      preferencias: "1",
    });

    const invalid = dashboardSearchSchema.parse({
      tab: "desconhecida",
      source: "bing",
      period: "99A",
      granularity: "semanas",
      country: "br;drop table",
    });
    expect(invalid.tab).toBeUndefined();
    expect(invalid.source).toBeUndefined();
    expect(invalid.period).toBeUndefined();
    expect(invalid.granularity).toBeUndefined();
    expect(invalid.country).toBeUndefined();
  });

  it("preserves sibling filters when merging updates and removes cleared keys", () => {
    const merged = mergeDashboardSearch(
      { tab: "overview", source: "ai", period: "1A", country: "bra" },
      { tab: "countries", country: undefined },
    );

    expect(merged).toEqual({
      tab: "countries",
      source: "ai",
      period: "1A",
    });
  });
});

describe("SearchOverview period and location resolution", () => {
  it("computes inclusive windows and clamps 2A/all to the 400-day backend limit", () => {
    const ref = new Date("2026-06-15T12:00:00.000Z");
    const oneMonth = resolveSearchOverviewPeriod("1M", ref);
    expect(oneMonth).toMatchObject({
      startDate: "2026-05-17",
      endDate: "2026-06-15",
      appliedDays: 30,
      clamped: false,
    });

    const twoYears = resolveSearchOverviewPeriod("2A", ref);
    expect(twoYears.appliedDays).toBe(400);
    expect(twoYears.clamped).toBe(true);
    expect(
      searchOverviewInputSchema.safeParse({
        projectId: "11111111-1111-4111-8111-111111111111",
        startDate: twoYears.startDate,
        endDate: twoYears.endDate,
      }).success,
    ).toBe(true);
  });

  it("maps single ISO or numeric country filter to locationCode and leaves multi-select unfiltered", () => {
    expect(resolveLocationCodeFilter(parseCountryParam("bra"))).toBe(2076);
    expect(resolveLocationCodeFilter(parseCountryParam("2076"))).toBe(2076);
    expect(
      resolveLocationCodeFilter(parseCountryParam("bra,prt")),
    ).toBeUndefined();
  });
});

describe("SearchOverviewGrowth", () => {
  it("classifies equivalent-period winners and losers with inverted rank polarity and skips missing baselines", () => {
    const overview = makeOverview();
    const growth = buildGrowthComparison(overview);

    expect(growth.winners.map((r) => r.indicator.key)).toEqual([
      "ai_visibility",
      "monitored_position",
    ]);
    expect(growth.losers.map((r) => r.indicator.key)).toEqual([
      "gsc_average_position",
    ]);
    expect(growth.unavailable.map((r) => r.indicator.key)).toEqual([
      "ga4_organic_sessions",
    ]);

    const html = renderToStaticMarkup(
      createElement(SearchOverviewGrowth, { overview }),
    );
    expect(html).toContain("01/03/2026–31/03/2026");
    expect(html).toContain("29/01/2026–28/02/2026");
    expect(html).toContain("Ganhadores");
    expect(html).toContain("Perdedores");
    expect(html).toContain("Posição monitorada");
    expect(html).toContain("Posição média no Search Console");
    expect(html).toContain("Sem base comparável");
  });
});

describe("SearchOverviewCountryCompare", () => {
  it("merges GSC countries and AI markets side-by-side, honors selection, and keeps missing sources distinct from zero", () => {
    const overview = makeOverview();
    const full = buildCountryComparison(overview, new Set());
    expect(full.comparedRows.map((r) => r.code)).toEqual(["BR", "PT", "CO"]);

    const br = full.comparedRows[0];
    expect(br.clicks).toBe(420);
    expect(br.aiVisibility).toBe(41);

    const co = full.comparedRows[2];
    expect(co.clicks).toBeNull();
    expect(co.aiVisibility).toBe(20);
    expect(full.leaders.aiVisibility).toBe("BR");
    expect(full.leaders.averagePosition).toBe("BR");

    const filteredHtml = renderToStaticMarkup(
      createElement(SearchOverviewCountryCompare, {
        overview,
        source: "ai",
        selectedCountries: new Set(["BR", "CO"]),
        onSelectedCountriesChange: vi.fn(),
      }),
    );
    const $ = load(filteredHtml);
    const headerCodes = $("table thead th")
      .map((_, el) => $(el).text().trim())
      .get();
    expect(headerCodes.some((h) => h.includes("BR"))).toBe(true);
    expect(headerCodes.some((h) => h.includes("CO"))).toBe(true);
    expect(headerCodes.some((h) => h.includes("PT"))).toBe(false);
    // CO has no GSC clicks -> rendered as "—" rather than "0".
    expect(filteredHtml).toContain("—");
  });
});

describe("SearchOverviewCsv", () => {
  it("matches active filters/granularity and neutralizes CSV formula injection payloads", () => {
    const overview = makeOverview({
      citedSources: {
        distinctUrls: 3,
        domains: [
          { domain: "=cmd|' /C calc'!A0", urls: 1, citations: 5 },
          { domain: '+HYPERLINK("http://x")', urls: 1, citations: 3 },
          { domain: "@evil.example", urls: 1, citations: 2 },
        ],
      },
    });

    const aiMonthlyCsv = buildSearchOverviewCsv({
      overview,
      tab: "overview",
      source: "ai",
      period: "6M",
      granularity: "month",
      selectedCountries: new Set(["2076"]),
    });

    // Monthly aggregation merges 2026-02-10 (20/6) + 2026-02-20 (30/15) -> 50 answers, 21 mentions, 42%.
    expect(aiMonthlyCsv).toContain('"2026-02","50","21","42"');
    expect(aiMonthlyCsv).toContain("\"'=cmd|' /C calc'!A0\"");
    expect(aiMonthlyCsv).toContain('"\'+HYPERLINK(""http://x"")"');
    expect(aiMonthlyCsv).toContain('"\'@evil.example"');
    expect(aiMonthlyCsv).toContain('"Meses"');
    expect(aiMonthlyCsv).toContain('"2076"');

    const countriesCsv = buildSearchOverviewCsv({
      overview,
      tab: "countries",
      source: "google",
      period: "1A",
      granularity: "day",
      selectedCountries: new Set(["prt"]),
    });
    expect(countriesCsv).toContain('"PT"');
    expect(countriesCsv).not.toContain('"BR"');

    const growthCsv = buildSearchOverviewCsv({
      overview,
      tab: "growth",
      source: "ai",
      period: "1M",
      granularity: "day",
      selectedCountries: new Set(),
    });
    expect(growthCsv).toContain('"Posição monitorada","Ganhador"');
    expect(growthCsv).toContain('"Posição média no Search Console","Perdedor"');
    expect(
      buildSearchOverviewCsvFilename("growth", "ai", "1M", "2026-03-31"),
    ).toBe("painel-crescimento-ai-1m-2026-03-31.csv");
  });
});
