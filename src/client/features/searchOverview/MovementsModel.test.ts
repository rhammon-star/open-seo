import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { describe, expect, it, vi } from "vitest";
import { computeRankingMovements } from "@/server/features/rankingDigest/services/rankingMovementsModel";
import {
  buildMovementsCsv,
  describeSubscriptionStatus,
  parseMovementsLink,
} from "./MovementsFormat";
import {
  buildUrlGroupViews,
  computeMovementsSummary,
  resolveEffectiveDevice,
  type MovementsFilterState,
  type RankingSubscriptionView,
} from "./MovementsModel";
import { MovementsRows } from "./MovementsRows";

const SAMPLE_RESULT = computeRankingMovements(
  [
    { keyword: "seo tecnico", position: 12, url: "https://site.com/guia" },
    { keyword: "auditoria seo", position: 3, url: "https://site.com/guia" },
    { keyword: "backlinks br", position: null, url: null },
    { keyword: "core web vitals", position: 8, url: "https://site.com/cwv" },
    { keyword: "seo local", position: 14, url: "https://site.com/antiga" },
    { keyword: "estavel", position: 5, url: "https://site.com/estavel" },
  ],
  [
    { keyword: "seo tecnico", position: 7, url: "https://site.com/guia" },
    { keyword: "auditoria seo", position: 9, url: "https://site.com/guia" },
    { keyword: "backlinks br", position: 2, url: "https://site.com/links" },
    { keyword: "core web vitals", position: null, url: null },
    { keyword: "seo local", position: 9, url: "https://site.com/nova" },
    { keyword: "estavel", position: 5, url: "https://site.com/estavel" },
    { keyword: "termo novo", position: 1, url: "https://site.com/novo" },
  ],
);

const DEFAULT_FILTERS: MovementsFilterState = {
  tab: "improved",
  search: "",
  minChange: "0",
  transition: "all",
  sortBy: "magnitude_desc",
};

describe("MovementsModel", () => {
  it("keeps opposite movements separate and counts Top 3 / Top 10 transitions without counting firstObservation", () => {
    const summary = computeMovementsSummary(SAMPLE_RESULT);

    expect(summary.positionsGained).toBe(5);
    expect(summary.positionsLost).toBe(6);
    expect(summary.counts).toMatchObject({
      improved: 1,
      declined: 1,
      entered: 1,
      left: 1,
      urlChanged: 1,
      firstObservation: 1,
    });
    // backlinks br (null->2) entered Top 3 & Top 10; auditoria seo (3->9) left Top 3;
    // seo tecnico (12->7) and seo local (14->9) entered Top 10; core web vitals (8->null) left Top 10;
    // termo novo (firstObservation at pos 1) must NOT count as a transition.
    expect(summary.top3).toEqual({ entered: 1, left: 1 });
    expect(summary.top10).toEqual({ entered: 3, left: 1 });
    expect(summary.hasAnyChange).toBe(true);
  });

  it("distinguishes no-change periods even when firstObservation or notChecked exist", () => {
    const onlyUnchanged = computeRankingMovements(
      [
        { keyword: "igual", position: 4, url: "https://site.com/a" },
        { keyword: "falhou", position: 6, url: "https://site.com/b" },
      ],
      [
        { keyword: "igual", position: 4, url: "https://site.com/a" },
        { keyword: "nova", position: 2, url: "https://site.com/c" },
      ],
    );

    const summary = computeMovementsSummary(onlyUnchanged);
    expect(summary.hasAnyChange).toBe(false);
    expect(summary.notChecked).toBe(1);
    expect(summary.counts.firstObservation).toBe(1);
    expect(summary.top3).toEqual({ entered: 0, left: 0 });
  });

  it("separates tabs, preserves opposite-direction counts on mixed URLs, and filters by search and transition", () => {
    const up = buildUrlGroupViews(SAMPLE_RESULT, {
      ...DEFAULT_FILTERS,
      tab: "improved",
    });
    expect(up).toHaveLength(1);
    expect(up[0]).toMatchObject({
      url: "https://site.com/guia",
      tabPositionsGained: 5,
      allPositionsLost: 6,
      oppositeDeclinedCount: 1,
    });

    const swapped = buildUrlGroupViews(SAMPLE_RESULT, {
      ...DEFAULT_FILTERS,
      tab: "urlChanged",
      search: "antiga",
      transition: "entered_top10",
    });
    expect(swapped.map((g) => g.url)).toEqual(["https://site.com/nova"]);

    const highThreshold = buildUrlGroupViews(SAMPLE_RESULT, {
      ...DEFAULT_FILTERS,
      tab: "declined",
      minChange: "5",
    });
    expect(highThreshold).toHaveLength(1);
    expect(highThreshold[0]?.movements[0]?.delta).toBe(-6);
  });

  it("exports CSV with formula-injection protection, real dates, and signed deltas", () => {
    const dangerous = computeRankingMovements(
      [{ keyword: "=SUM(A1)", position: 10, url: "https://site.com/a" }],
      [{ keyword: "=SUM(A1)", position: 4, url: "https://site.com/a" }],
    );
    const groups = buildUrlGroupViews(dangerous, DEFAULT_FILTERS);
    const csv = buildMovementsCsv(groups, {
      period: "daily",
      device: "desktop",
      marketLabel: "Brazil (PT)",
      previousRunAt: "2026-12-10 08:00:00",
      currentRunAt: "2026-12-11 08:00:00",
    });

    expect(csv).toContain("\"'=SUM(A1)\"");
    expect(csv).toContain('"6"');
    expect(csv).toContain('"10/12/2026"');
    expect(csv).toContain('"11/12/2026"');
    expect(csv).toContain('"Posição monitorada (Rank tracking)"');
  });

  it("parses #movimentos email links safely and clamps device to the tracked config", () => {
    expect(parseMovementsLink("#outra", "")).toBeNull();
    expect(
      parseMovementsLink(
        "#movimentos?periodo=semanal&dispositivo=celular&aba=cairam&preferencias=1",
        "",
      ),
    ).toEqual({
      scrollToSection: true,
      openPreferences: true,
      period: "weekly",
      device: "mobile",
      tab: "declined",
      configId: undefined,
      search: undefined,
    });
    expect(parseMovementsLink("#movimentos-preferencias", "")).toMatchObject({
      scrollToSection: true,
      openPreferences: true,
    });

    expect(resolveEffectiveDevice("desktop", "mobile")).toBe("mobile");
    expect(resolveEffectiveDevice("mobile", "both")).toBe("mobile");
  });

  it.each<[RankingSubscriptionView, "active" | "inactive" | "unverified", string]>([
    [
      {
        email: "a@b.com",
        emailVerified: true,
        cancelledAt: null,
        updatedAt: "2026-12-11T08:00:00Z",
        preferences: {
          enabled: true,
          frequency: "daily",
          timezone: "America/Sao_Paulo",
          sendHour: 8,
          weeklyDay: 1,
          minPositionChange: 3,
        },
      },
      "active",
      "Alertas ativos · Diário às 08:00",
    ],
    [
      {
        email: "a@b.com",
        emailVerified: true,
        cancelledAt: "2026-12-10T08:00:00Z",
        updatedAt: "2026-12-10T08:00:00Z",
        preferences: {
          enabled: false,
          frequency: "weekly",
          timezone: "America/Sao_Paulo",
          sendHour: 9,
          weeklyDay: 1,
          minPositionChange: 3,
        },
      },
      "inactive",
      "Alertas desativados",
    ],
    [
      {
        email: "a@b.com",
        emailVerified: false,
        cancelledAt: null,
        updatedAt: "2026-12-10T08:00:00Z",
        preferences: {
          enabled: false,
          frequency: "daily",
          timezone: "America/Sao_Paulo",
          sendHour: 8,
          weeklyDay: 1,
          minPositionChange: 3,
        },
      },
      "unverified",
      "E-mail não verificado",
    ],
  ])("describes subscription state (%s)", (sub, tone, label) => {
    expect(describeSubscriptionStatus(sub)).toMatchObject({ tone, label });
  });
});

describe("MovementsRows rendering", () => {
  it("renders expanded query rows with signed deltas and drops non-http(s) URL links", () => {
    const unsafe = computeRankingMovements(
      [{ keyword: "termo seguro", position: 12, url: "javascript:alert(1)" }],
      [{ keyword: "termo seguro", position: 7, url: "javascript:alert(1)" }],
    );
    const groups = buildUrlGroupViews(unsafe, DEFAULT_FILTERS);
    const html = renderToStaticMarkup(
      createElement(MovementsRows, {
        groups,
        tab: "improved",
        expandedKeys: new Set(groups.map((g) => g.key)),
        onToggleKey: vi.fn(),
        hasActiveFilters: false,
        onResetFilters: vi.fn(),
      }),
    );
    const $ = load(html);
    expect($("a[href^='javascript:']")).toHaveLength(0);
    expect($.text()).toContain("termo seguro");
    expect($.text()).toContain("+5");
    expect($.text()).toContain("Entrou Top 10");
  });
});
