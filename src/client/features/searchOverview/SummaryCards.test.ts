import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type {
  SearchOverview,
  SearchOverviewIndicator,
} from "@/types/schemas/searchOverview";
import { SearchOverviewSummary } from "./SummaryCards";

function makeCard(
  overrides: Partial<SearchOverviewIndicator> & {
    key: string;
    label: string;
  },
): SearchOverviewIndicator {
  return {
    value: 10,
    previous: 8,
    change: 2,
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
        value: 38.5,
        previous: 32,
        change: 6.5,
        unit: "percent",
        measure: "estimate",
        source: "ai_visibility",
        coverage: {
          status: "partial",
          observed: 18,
          expected: 20,
          note: "Respostas válidas que mencionam a marca.",
        },
      }),
      makeCard({
        key: "ai_cited_urls",
        label: "URLs distintas citadas por IA",
        value: 14,
        previous: null,
        change: null,
        unit: "count",
        measure: "count",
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
        coverage: {
          status: "complete",
          observed: 25,
          expected: 25,
          note: "Média das palavras monitoradas encontradas.",
        },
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
        key: "gsc_clicks",
        label: "Cliques orgânicos",
        value: 1200,
        previous: 1000,
        change: 200,
        measure: "clicks",
        source: "google_search_console",
      }),
      makeCard({
        key: "gsc_impressions",
        label: "Impressões orgânicas",
        value: 150_000,
        previous: 0,
        change: 150_000,
        measure: "impressions",
        source: "google_search_console",
      }),
      makeCard({
        key: "ga4_organic_sessions",
        label: "Sessões orgânicas",
        value: 940,
        previous: 800,
        change: 140,
        measure: "sessions",
        source: "google_analytics",
      }),
      makeCard({
        key: "referring_domains",
        label: "Domínios de referência",
        value: 74,
        previous: 70,
        change: 4,
        source: "backlinks_snapshot",
      }),
    ],
    series: { aiVisibility: [], rankBands: [] },
    snapshots: {
      positionBands: {
        asOf: "2026-03-30",
        bands: {
          top3: 6,
          top4to10: 9,
          top11to20: 4,
          over20: 3,
          notFound: 2,
          notChecked: 5,
        },
      },
      backlinks: {
        asOf: "2026-03-29",
        backlinks: 480,
        referringDomains: 74,
      },
    },
    countries: [],
    aiMarkets: [],
    aiEngines: [
      { engine: "gemini", answers: 10, mentions: 3, visibility: 30 },
      { engine: "chatgpt", answers: 10, mentions: 6, visibility: 60 },
      { engine: "google_ai_overview", answers: 8, mentions: 2, visibility: 25 },
      { engine: "claude", answers: 5, mentions: 1, visibility: 20 },
    ],
    citedSources: { distinctUrls: 14, domains: [] },
    ...overrides,
  };
}

function renderSummary(overview: SearchOverview) {
  return renderToStaticMarkup(
    createElement(SearchOverviewSummary, { overview }),
  );
}

describe("SearchOverviewSummary", () => {
  it("renders AI gauge, ordered engines, SEO 4x2 metrics, sources, and never labels Authority Score", () => {
    const html = renderSummary(makeOverview());

    expect(html).toContain("Pesquisa com IA");
    expect(html).toContain("SEO");
    expect(html).toContain('role="meter"');
    expect(html).toContain('aria-valuenow="38.5"');
    expect(html).toContain("38,5%");
    expect(html).toContain("+6,5 p.p. vs período anterior");
    expect(html).toContain("Cobertura parcial (18/20)");
    expect(html).toContain("Páginas citadas");
    // Total mentions across engines = 3 + 6 + 2 + 1 = 12.
    expect(html).toContain(">12<");
    // Engines follow visual order: ChatGPT before Google AI Overviews before Gemini before Claude.
    const chatgptIdx = html.indexOf("ChatGPT");
    const aioIdx = html.indexOf("Google AI Overviews");
    const geminiIdx = html.indexOf("Gemini");
    const claudeIdx = html.indexOf("Claude");
    expect(chatgptIdx).toBeGreaterThan(-1);
    expect(chatgptIdx).toBeLessThan(aioIdx);
    expect(aioIdx).toBeLessThan(geminiIdx);
    expect(geminiIdx).toBeLessThan(claudeIdx);

    // Distinct SEO metrics, sources, ranked snapshot (6+9+4+3=22), backlinks (480).
    expect(html).toContain("Posição monitorada");
    expect(html).toContain("Posição média no Search Console");
    expect(html).toContain("Palavras monitoradas ranqueadas");
    expect(html).toContain(">22<");
    expect(html).toContain(">480<");
    expect(html).toContain("+20% vs período anterior");
    expect(html).toContain("01/03/2026–31/03/2026 vs 29/01/2026–28/02/2026");
    // Zero previous base falls back to absolute delta instead of Infinity%.
    expect(html).toContain("+150.000 vs período anterior");
    expect(html).not.toContain("Infinity");
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("Authority Score");
  });

  it("treats lower search position change as positive and higher as negative", () => {
    const html = renderSummary(makeOverview());

    expect(html).toContain(
      'text-emerald-600 dark:text-emerald-400">-3,2 posições vs período anterior',
    );
    expect(html).toContain(
      'text-rose-600 dark:text-rose-400">+1,5 posições vs período anterior',
    );
    expect(html).toContain("Menor posição é melhor.");
  });

  it("renders unavailability and missing comparable base without fabricating zeroes", () => {
    const emptyOverview = makeOverview({
      cards: [
        makeCard({
          key: "ai_visibility",
          label: "Visibilidade em IA",
          value: null,
          previous: null,
          change: null,
          unit: "percent",
          measure: "estimate",
          source: "ai_visibility",
          asOf: null,
          coverage: {
            status: "missing",
            observed: 0,
            expected: 0,
            note: null,
          },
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
      aiEngines: [],
      snapshots: { positionBands: null, backlinks: null },
      citedSources: { distinctUrls: 0, domains: [] },
    });

    const html = renderSummary(emptyOverview);

    expect(html).toContain("Indisponível");
    expect(html).toContain("Sem base comparável");
    expect(html).toContain("Sem respostas de IA no período.");
    expect(html).toContain("Fonte não conectada ao projeto.");
    expect(html).not.toContain("undefined");
  });
});
