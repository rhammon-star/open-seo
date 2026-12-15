import { groupBy, sort } from "remeda";
import { getTracker } from "@/server/features/ai-visibility/repositories/aiVisibilityConfigurationRepository";
import { loadAiOpportunities } from "@/server/features/ai-visibility/services/aiVisibilityOpportunities";
import { resolveDateRange } from "@/server/features/gsc/searchAnalytics";
import { GscService } from "@/server/features/gsc/services/GscService";
import { ProjectNonCommercialPathRepository } from "@/server/features/projects/repositories/ProjectNonCommercialPathRepository";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { matchesNonCommercialPath } from "@/shared/nonCommercialPaths";
import { intentKey } from "@/shared/searchIntent";
import { inferTopicIntent } from "@/shared/topicResearch";
import type {
  Top10Action,
  Top10Move,
  Top10Weekly,
} from "@/types/schemas/top10Actions";
import { Top10ActionsRepository } from "./top10ActionsRepository";

// The weekly summary is for the Brazilian market in Portuguese.
const MARKET = { locationCode: 2076, languageCode: "pt" } as const;
const GSC_COUNTRY = "bra";
const MAX_ACTIONS_PER_URL = 5;
const MIN_IMPRESSIONS = 10;
const DAY_MS = 86_400_000;

const round1 = (value: number) => Math.round(value * 10) / 10;
const day = (date: Date) => date.toISOString().slice(0, 10);
const QUESTION =
  /\?|^(como|o que|qual|quais|por que|porque|quando|onde|quem)\b/;

/**
 * Product and price terms rather than how-to questions. Pages under a path the
 * project declared non-commercial never count.
 */
function isCommercial(
  text: string,
  url: string | null,
  nonCommercialPaths: readonly string[],
) {
  if (matchesNonCommercialPath(url, nonCommercialPaths)) return false;
  const lower = text.toLowerCase().trim();
  return (
    inferTopicIntent(lower, MARKET.languageCode) !== "informational" ||
    !QUESTION.test(lower)
  );
}

function measureFrom(now: number, metric: string) {
  const at = (days: number) =>
    new Date(now + days * DAY_MS).toISOString().slice(0, 10);
  return { metric, at28: at(28), at56: at(56) };
}

/** Closeness to position 10 (40), demand (30), commercial (15), existing page (15). */
function seoPriority(input: {
  position: number;
  demand: number;
  commercial: boolean;
  hasUrl: boolean;
}) {
  const closeness = Math.max(0, Math.min(1, (21 - input.position) / 10));
  const demand = Math.min(1, Math.log10(input.demand + 1) / 4);
  return Math.round(
    closeness * 40 +
      demand * 30 +
      (input.commercial ? 15 : 0) +
      (input.hasUrl ? 15 : 0),
  );
}

async function loadGsc(projectId: string, start: string, end: string) {
  try {
    const result = await GscService.getPerformance({
      projectId,
      dimensions: ["query", "page"],
      startDate: start,
      endDate: end,
      filters: [
        { dimension: "country", operator: "equals", expression: GSC_COUNTRY },
      ],
      rowLimit: 5000,
      type: "web",
      dataState: "all",
    });
    return { status: "ready" as const, rows: result.rows };
  } catch (error) {
    return {
      status:
        error instanceof GscNotConnectedError
          ? ("not_connected" as const)
          : ("unavailable" as const),
      rows: [] as GscSearchAnalyticsRow[],
    };
  }
}

/** Best page per query with impression-weighted position, clicks and impressions. */
function byQuery(rows: GscSearchAnalyticsRow[]) {
  const out = new Map<
    string,
    {
      query: string;
      url: string | null;
      clicks: number;
      impressions: number;
      weighted: number;
      bestPageImpressions: number;
    }
  >();
  for (const row of rows) {
    const [query, page] = row.keys ?? [];
    if (!query) continue;
    const entry = out.get(query) ?? {
      query,
      url: null,
      clicks: 0,
      impressions: 0,
      weighted: 0,
      bestPageImpressions: 0,
    };
    entry.clicks += row.clicks;
    entry.impressions += row.impressions;
    entry.weighted += row.position * row.impressions;
    if (page && row.impressions > entry.bestPageImpressions) {
      entry.url = page;
      entry.bestPageImpressions = row.impressions;
    }
    out.set(query, entry);
  }
  return new Map(
    [...out].map(([query, e]) => [
      query,
      {
        query,
        url: e.url,
        clicks: e.clicks,
        impressions: e.impressions,
        position: e.impressions ? round1(e.weighted / e.impressions) : null,
      },
    ]),
  );
}

const inTop10 = (position: number | null) =>
  position !== null && position <= 10;

/**
 * Weekly actions to reach the Top 10 and earn AI citations, from data already
 * collected (Search Console, Rank Tracker, saved AI answers). It never calls a
 * paid provider and never publishes anything.
 */
async function getWeeklyActions(input: {
  projectId: string;
}): Promise<Top10Weekly> {
  const now = Date.now();
  const current = resolveDateRange({ dateRange: "last_28_days" });
  const previousEnd = new Date(`${current.startDate}T00:00:00Z`);
  previousEnd.setUTCDate(previousEnd.getUTCDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setUTCDate(previousStart.getUTCDate() - 27);

  const [gscNow, gscBefore, snapshots, tracker, opportunities, nonCommercial] =
    await Promise.all([
      loadGsc(input.projectId, current.startDate, current.endDate),
      loadGsc(input.projectId, day(previousStart), day(previousEnd)),
      Top10ActionsRepository.listRankSnapshots({
        projectId: input.projectId,
        ...MARKET,
        since: day(new Date(now - 56 * DAY_MS)),
      }),
      getTracker(input.projectId),
      loadAiOpportunities({ projectId: input.projectId, days: 28 }),
      ProjectNonCommercialPathRepository.list(input.projectId),
    ]);
  // AI answers collected for another market say nothing about Brazil.
  const aiInMarket =
    tracker?.locationCode === MARKET.locationCode &&
    tracker.languageCode === MARKET.languageCode;
  const ai = aiInMarket
    ? opportunities
    : { ...opportunities, answered: 0, rows: [] };

  const actions = new Map<string, Top10Action>();
  const add = (action: Top10Action) => {
    const existing = actions.get(action.key);
    if (!existing) return actions.set(action.key, action);
    // The same intent from another source: keep one action, merge evidence.
    existing.sources = [...new Set([...existing.sources, ...action.sources])];
    existing.evidence.push(...action.evidence);
    existing.url ??= action.url;
    existing.priority = Math.max(existing.priority, action.priority);
  };

  // Search Console: queries on pages 2 (11-20) with observed demand.
  const gscQueries = byQuery(gscNow.rows);
  for (const q of gscQueries.values()) {
    if (q.position === null || q.position <= 10 || q.position > 20) continue;
    if (q.impressions < MIN_IMPRESSIONS) continue;
    const commercial = isCommercial(q.query, q.url, nonCommercial);
    add({
      key: `top10:${intentKey(q.query)}`,
      kind: "reach_top10",
      sources: ["gsc"],
      query: q.query,
      prompt: null,
      url: q.url,
      evidence: [
        `Search Console (28 dias, Brasil): posição ${q.position} · ${q.impressions} impressões · ${q.clicks} cliques`,
      ],
      priority: seoPriority({
        position: q.position,
        demand: q.impressions,
        commercial,
        hasUrl: !!q.url,
      }),
      commercial,
      measure: measureFrom(
        now,
        "Posição média e cliques da consulta no Search Console",
      ),
    });
  }

  // Rank Tracker: latest check per keyword and device, and a week before it.
  const series = groupBy(snapshots, (s) => `${s.keyword}|${s.device}`);
  const moves: Top10Move[] = [];
  for (const list of Object.values(series)) {
    const ordered = sort(list, (a, b) =>
      b.checkedAt.localeCompare(a.checkedAt),
    );
    const latest = ordered[0];
    if (!latest) continue;
    const weekBefore = day(
      new Date(
        new Date(latest.checkedAt.replace(" ", "T")).getTime() - 7 * DAY_MS,
      ),
    );
    const before = ordered.find((s) => s.checkedAt.slice(0, 10) <= weekBefore);
    // One move per keyword even when desktop and mobile both crossed.
    if (
      before &&
      inTop10(latest.position) !== inTop10(before.position) &&
      !moves.some((m) => m.query === latest.keyword)
    )
      moves.push({
        source: "rank_tracker",
        query: latest.keyword,
        url: latest.url ?? before.url,
        before: before.position,
        after: latest.position,
      });
    const position = latest.position;
    if (position === null || position <= 10 || position > 20) continue;
    const commercial = isCommercial(latest.keyword, latest.url, nonCommercial);
    add({
      key: `top10:${intentKey(latest.keyword)}`,
      kind: "reach_top10",
      sources: ["rank_tracker"],
      query: latest.keyword,
      prompt: null,
      url: latest.url,
      evidence: [
        `Rank Tracker (${latest.device === "mobile" ? "celular" : "desktop"}, ${latest.checkedAt.slice(0, 10)}): posição ${position}${latest.searchVolume ? ` · ${latest.searchVolume} buscas/mês` : ""}`,
      ],
      priority: seoPriority({
        position,
        demand: latest.searchVolume ?? 0,
        commercial,
        hasUrl: !!latest.url,
      }),
      commercial,
      measure: measureFrom(now, "Posição no Rank Tracker"),
    });
  }

  // Search Console Top 10 moves between the two 28-day periods.
  const gscPrevious = byQuery(gscBefore.rows);
  for (const q of gscQueries.values()) {
    const prev = gscPrevious.get(q.query);
    if (!prev || prev.impressions + q.impressions < MIN_IMPRESSIONS) continue;
    if (inTop10(q.position) !== inTop10(prev.position))
      moves.push({
        source: "gsc",
        query: q.query,
        url: q.url,
        before: prev.position,
        after: q.position,
      });
  }

  // AI: prompts whose answers cite competitors and none of your pages.
  for (const row of ai.rows) {
    const commercial = isCommercial(
      row.promptText,
      row.targetUrl,
      nonCommercial,
    );
    const gapShare = row.answered ? row.answers / row.answered : 0;
    add({
      key: `ai:${intentKey(row.promptText)}`,
      kind: "earn_ai_citation",
      sources: ["ai"],
      query: null,
      prompt: { id: row.promptId, text: row.promptText },
      url: row.targetUrl,
      evidence: [
        `IA (28 dias): ${row.answers} de ${row.answered} respostas citam ${row.sources
          .slice(0, 2)
          .map((s) => s.brand)
          .join(", ")} e nenhuma página sua`,
      ],
      priority: Math.round(
        30 + gapShare * 40 + (commercial ? 15 : 0) + (row.targetUrl ? 15 : 0),
      ),
      commercial,
      measure: measureFrom(now, "Respostas que citam sua página neste prompt"),
    });
  }

  const groups = sort(
    Object.values(groupBy([...actions.values()], (a) => a.url ?? "")).map(
      (list) => {
        const ranked = sort(
          list,
          (a, b) => b.priority - a.priority || a.key.localeCompare(b.key),
        );
        return {
          url: ranked[0]?.url ?? null,
          actions: ranked.slice(0, MAX_ACTIONS_PER_URL),
        };
      },
    ),
    (a, b) => (b.actions[0]?.priority ?? 0) - (a.actions[0]?.priority ?? 0),
  );

  const cited = new Map<string, Top10Weekly["citedSources"][number]>();
  for (const row of ai.rows)
    for (const source of row.sources) {
      const entry = cited.get(source.url) ?? {
        url: source.url,
        domain: source.domain,
        brand: source.brand,
        answers: 0,
      };
      entry.answers += source.answers;
      cited.set(source.url, entry);
    }

  const notes: string[] = [];
  if (gscNow.status === "not_connected")
    notes.push(
      "Search Console não conectado: faltam demanda observada (impressões e cliques) e ganhos e perdas do Search Console.",
    );
  if (gscNow.status === "unavailable")
    notes.push(
      "Não foi possível consultar o Search Console agora; as ações usam só Rank Tracker e IA.",
    );
  if (!snapshots.length)
    notes.push(
      "Sem verificações do Rank Tracker no Brasil em português nas últimas 8 semanas.",
    );
  if (tracker && !aiInMarket)
    notes.push(
      "O monitoramento de IA coleta em outro mercado; lacunas de citação no Brasil ficaram de fora.",
    );
  else if (!ai.answered)
    notes.push("Sem respostas de IA salvas nos últimos 28 dias.");

  return {
    generatedAt: new Date(now).toISOString(),
    market: MARKET,
    data: {
      gsc: gscNow.status,
      rankTracker: snapshots.length ? "ready" : "none",
      ai: ai.answered ? "ready" : "none",
    },
    notes,
    groups,
    gains: moves.filter((m) => inTop10(m.after)),
    losses: moves.filter((m) => !inTop10(m.after)),
    citedSources: sort(
      [...cited.values()],
      (a, b) => b.answers - a.answers,
    ).slice(0, 10),
  };
}

export const Top10ActionsService = { getWeeklyActions } as const;
