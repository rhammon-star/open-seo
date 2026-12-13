import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { describe, expect, it } from "vitest";
import { CompetitorEvolutionStatusNotice } from "@/client/features/competitorHistory/CompetitorEvolutionStatusNotice";
import { CompetitorEvolutionTable } from "@/client/features/competitorHistory/CompetitorEvolutionTable";
import {
  classifyCompetitorChange,
  filterCompetitorChanges,
  getCompetitorCollectionState,
  pickDefaultComparisonDates,
  summarizeCompetitorChanges,
} from "@/shared/competitorHistory";
import type { CompetitorSeriesChange } from "@/types/schemas/competitorHistory";

function makeChange(
  overrides: Partial<CompetitorSeriesChange> = {},
): CompetitorSeriesChange {
  return {
    domain: "rival1.com.br",
    keyword: "jaleco feminino",
    kind: "moved",
    fromStatus: "ranked",
    toStatus: "ranked",
    fromPosition: 8,
    toPosition: 4,
    positionDelta: -4,
    fromUrl: "https://rival1.com.br/jalecos",
    toUrl: "https://rival1.com.br/jalecos",
    fromSource: "dataforseo_ranked_keywords",
    toSource: "dataforseo_ranked_keywords",
    source: "dataforseo_ranked_keywords",
    ...overrides,
  };
}

const SAMPLE_CHANGES: CompetitorSeriesChange[] = [
  makeChange({
    keyword: "jaleco feminino",
    kind: "moved",
    fromPosition: 8,
    toPosition: 4,
    positionDelta: -4,
  }),
  makeChange({
    keyword: "avental cirurgico",
    kind: "moved",
    fromPosition: 3,
    toPosition: 6,
    positionDelta: 3,
  }),
  makeChange({
    keyword: "scrub medico",
    kind: "entered",
    fromStatus: "not_ranked",
    toStatus: "ranked",
    fromPosition: null,
    toPosition: 5,
    positionDelta: null,
    fromUrl: null,
    toUrl: "https://rival1.com.br/scrub",
  }),
  makeChange({
    keyword: "touca descartavel",
    kind: "exited",
    fromStatus: "ranked",
    toStatus: "not_ranked",
    fromPosition: 9,
    toPosition: null,
    positionDelta: null,
    fromUrl: "https://rival1.com.br/touca",
    toUrl: null,
  }),
  makeChange({
    keyword: "sapato hospitalar",
    kind: "url_changed",
    fromPosition: 6,
    toPosition: 2,
    positionDelta: -4,
    fromUrl: "https://rival1.com.br/sapato-v1",
    toUrl: "https://rival1.com.br/sapato-v2",
  }),
  makeChange({
    keyword: "mascara pff2",
    kind: "collection_failed",
    fromStatus: "ranked",
    toStatus: "collection_failed",
    fromPosition: 4,
    toPosition: null,
    positionDelta: null,
    fromUrl: "javascript:alert(1)",
    toUrl: "data:text/html,<script>",
  }),
];

describe("CompetitorEvolution shared model", () => {
  it("detects empty, single, and ready collection states", () => {
    expect(getCompetitorCollectionState([])).toBe("empty");
    expect(getCompetitorCollectionState(["2026-12-10"])).toBe("single");
    expect(
      getCompetitorCollectionState(["2026-12-01", "2026-12-10"]),
    ).toBe("ready");
    expect(pickDefaultComparisonDates(["2026-12-10"])).toBeNull();
    expect(
      pickDefaultComparisonDates(["2026-12-01", "2026-12-05", "2026-12-10"]),
    ).toEqual({ fromDate: "2026-12-05", toDate: "2026-12-10" });
  });

  it("classifies gains, losses, entries, exits, URL changes, and failures", () => {
    expect(SAMPLE_CHANGES.map(classifyCompetitorChange)).toEqual([
      "gain",
      "loss",
      "entered",
      "exited",
      "url_changed",
      "collection_failed",
    ]);

    const summary = summarizeCompetitorChanges(SAMPLE_CHANGES);
    expect(summary.total).toBe(6);
    expect(summary.counts).toEqual({
      gain: 1,
      loss: 1,
      entered: 1,
      exited: 1,
      url_changed: 1,
      collection_failed: 1,
      unknown: 0,
    });
    expect(summary.byDomain).toHaveLength(1);
    expect(
      filterCompetitorChanges(SAMPLE_CHANGES, {
        category: "url_changed",
        search: "sapato",
      }).map((c) => c.keyword),
    ).toEqual(["sapato hospitalar"]);
  });
});

describe("CompetitorEvolution UI", () => {
  it("indicates clearly when there is only one collection or none", () => {
    const singleHtml = renderToStaticMarkup(
      createElement(CompetitorEvolutionStatusNotice, {
        dates: ["2026-12-10"],
      }),
    );
    expect(singleHtml).toContain("Somente 1 coleta disponível (10/12/2026)");

    const emptyHtml = renderToStaticMarkup(
      createElement(CompetitorEvolutionStatusNotice, { dates: [] }),
    );
    expect(emptyHtml).toContain("Nenhuma coleta registrada ainda");
  });

  it("renders gains, losses, entries, exits vs failures, URL changes, and only safe http(s) evidence links", () => {
    const html = renderToStaticMarkup(
      createElement(CompetitorEvolutionTable, {
        changes: SAMPLE_CHANGES,
        targetDomain: "jaleca.com.br",
        fromDate: "2026-12-01",
        toDate: "2026-12-08",
      }),
    );
    const $ = load(html);

    expect($("table caption").text()).toContain("01/12/2026 e 08/12/2026");
    expect($("thead th[scope='col']")).toHaveLength(5);

    const text = $.text();
    expect(text).toContain("Ganho");
    expect(text).toContain("+4 pos.");
    expect(text).toContain("Perda");
    expect(text).toContain("-3 pos.");
    expect(text).toContain("Entrada");
    expect(text).toContain("Saída confirmada");
    expect(text).toContain("Troca de URL");
    expect(text).toContain("Falha de coleta");
    expect(text).toContain("Amostra incompleta ou falha — não é saída");

    // URL change shows both before and after safe evidence links.
    expect(
      $("a[href='https://rival1.com.br/sapato-v1']").length,
    ).toBe(1);
    expect(
      $("a[href='https://rival1.com.br/sapato-v2']").length,
    ).toBe(1);

    // Unsafe URLs must never become clickable links.
    expect($("a[href^='javascript:']")).toHaveLength(0);
    expect($("a[href^='data:']")).toHaveLength(0);
  });
});
