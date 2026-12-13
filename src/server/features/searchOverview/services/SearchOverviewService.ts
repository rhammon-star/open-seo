import { Ga4OrganicOverviewService } from "@/server/features/ga4/services/Ga4OrganicOverviewService";
import { GscService } from "@/server/features/gsc/services/GscService";
import { MARKET } from "@/shared/market";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { SearchOverviewRepository } from "@/server/features/searchOverview/repositories/SearchOverviewRepository";
import type {
  SearchOverview,
  SearchOverviewCoverage,
  SearchOverviewIndicator,
  SearchOverviewInput,
} from "@/types/schemas/searchOverview";
import {
  change,
  coverageOf,
  gscCountries,
  round1,
  summarizeAi,
  summarizeGsc,
  summarizeRank,
  type GscRow,
} from "./searchOverviewModel";

const DAY_MS = 86_400_000;
const GSC_LAG_DAYS = 3;

const day = (date: Date) => date.toISOString().slice(0, 10);

function resolvePeriod(
  input: Pick<SearchOverviewInput, "startDate" | "endDate">,
) {
  const start = new Date(`${input.startDate}T00:00:00.000Z`);
  const end = new Date(`${input.endDate}T23:59:59.999Z`);
  const days = Math.round((end.getTime() - start.getTime()) / DAY_MS);
  const previousEnd = new Date(start.getTime() - 1);
  const previousStart = new Date(start.getTime() - days * DAY_MS);
  return { start, end, previousStart, previousEnd };
}

type Loaded<T> =
  | { status: "ok"; data: T }
  | { status: "not_connected" | "error" };

/** Free first-party reads; a failure only blanks that source's cards. */
async function load<T>(read: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { status: "ok", data: await read() };
  } catch (error) {
    if (
      error instanceof GscNotConnectedError ||
      (error instanceof Ga4ReportError && error.code === "ga4_not_connected")
    )
      return { status: "not_connected" };
    return { status: "error" };
  }
}

function unavailable(
  status: "not_connected" | "error",
): SearchOverviewCoverage {
  return {
    status,
    observed: 0,
    expected: null,
    note:
      status === "not_connected"
        ? "Fonte não conectada ao projeto."
        : "Falha ao ler a fonte; tente novamente.",
  };
}

async function getOverview(input: {
  projectId: string;
  filters: Omit<SearchOverviewInput, "projectId">;
}): Promise<SearchOverview> {
  const { projectId, filters } = input;
  const period = resolvePeriod(filters);
  const gscRequest = (startDate: string, endDate: string) =>
    GscService.getPerformance({
      projectId,
      dimensions: ["country"],
      startDate,
      endDate,
      rowLimit: 1000,
      filters: [
        {
          dimension: "country",
          operator: "equals",
          expression: MARKET.gscCountry,
        },
        ...(filters.device
          ? [
              {
                dimension: "device" as const,
                operator: "equals" as const,
                expression: filters.device.toUpperCase(),
              },
            ]
          : []),
      ],
    });

  const [aiRows, rankRuns, backlinksNow, backlinksBefore, gsc, gscBefore, ga4] =
    await Promise.all([
      SearchOverviewRepository.listAiObservations({
        projectId,
        fromIso: period.previousStart.toISOString(),
        toIso: period.end.toISOString(),
        engine: filters.engine,
        locationCode: MARKET.locationCode,
      }),
      SearchOverviewRepository.listRankRuns({
        projectId,
        from: period.previousStart,
        to: period.end,
        locationCode: MARKET.locationCode,
      }),
      SearchOverviewRepository.getBacklinkSnapshotAt(projectId, period.end),
      SearchOverviewRepository.getBacklinkSnapshotAt(
        projectId,
        period.previousEnd,
      ),
      load(() => gscRequest(filters.startDate, filters.endDate)),
      load(() =>
        gscRequest(day(period.previousStart), day(period.previousEnd)),
      ),
      load(() =>
        Ga4OrganicOverviewService.getOrganicOverview({
          projectId,
          startDate: filters.startDate,
          endDate: filters.endDate,
        }),
      ),
    ]);

  // AI
  const splitIso = period.start.toISOString();
  const currentAi = aiRows.filter((row) => row.createdAt >= splitIso);
  const previousAi = aiRows.filter((row) => row.createdAt < splitIso);
  const validCurrentIds = currentAi
    .filter((row) => row.status === "completed" && row.hasAnswer === 1)
    .map((row) => row.observationId);
  const sources = await SearchOverviewRepository.listAiSources(validCurrentIds);
  const ai = summarizeAi(currentAi, sources);
  const aiBefore = summarizeAi(previousAi, []);

  // Rank tracking
  const rankSplit = period.start.toISOString().slice(0, 10);
  const runsCurrent = rankRuns.filter(
    (run) => run.startedAt.slice(0, 10) >= rankSplit,
  );
  const runsBefore = rankRuns.filter(
    (run) => run.startedAt.slice(0, 10) < rankSplit,
  );
  const snapshots = await SearchOverviewRepository.listRankSnapshots(
    rankRuns.map((run) => run.runId),
    filters.device,
  );
  const rank = summarizeRank(runsCurrent, snapshots);
  const rankBefore = summarizeRank(runsBefore, snapshots);

  // Search Console and Analytics
  const gscRows: GscRow[] = gsc.status === "ok" ? gsc.data.rows : [];
  const gscTotals = summarizeGsc(gscRows);
  const gscPrev =
    gscBefore.status === "ok" ? summarizeGsc(gscBefore.data.rows) : null;
  const gscPrevHasBase = gscPrev !== null && gscPrev.impressions > 0;
  const gscCoverage: SearchOverviewCoverage =
    gsc.status !== "ok"
      ? unavailable(gsc.status)
      : coverageOf(
          gscRows.length,
          null,
          period.end.getTime() > Date.now() - GSC_LAG_DAYS * DAY_MS
            ? "Os últimos dias do Search Console ainda podem mudar."
            : null,
        );
  const ga4Data = ga4.status === "ok" ? ga4.data : null;
  const sessions =
    typeof ga4Data?.current?.sessions === "number"
      ? ga4Data.current.sessions
      : null;
  const sessionsBefore =
    typeof ga4Data?.previous?.sessions === "number"
      ? ga4Data.previous.sessions
      : null;

  const card = (
    c: Omit<SearchOverviewIndicator, "change"> & { change?: number | null },
  ): SearchOverviewIndicator => ({
    ...c,
    change: c.change ?? change(c.value, c.previous),
  });

  const cards: SearchOverviewIndicator[] = [
    card({
      key: "ai_visibility",
      label: "Visibilidade em IA",
      value: ai.visibility,
      previous: aiBefore.visibility,
      unit: "percent",
      measure: "estimate",
      source: "ai_visibility",
      asOf: ai.asOf,
      coverage: coverageOf(
        ai.answers,
        ai.expected,
        "Respostas válidas que mencionam a marca, em prompts sem a marca.",
      ),
    }),
    card({
      key: "ai_cited_urls",
      label: "URLs distintas citadas por IA",
      value: ai.answers ? ai.distinctUrls : null,
      previous: null,
      unit: "count",
      measure: "count",
      source: "ai_visibility",
      asOf: ai.asOf,
      coverage: coverageOf(ai.answers, ai.expected),
    }),
    card({
      key: "monitored_position",
      label: "Posição monitorada",
      value: rank.averagePosition,
      previous: rankBefore.averagePosition,
      unit: "position",
      measure: "estimate",
      source: "rank_tracking",
      asOf: rank.snapshot?.asOf ?? null,
      coverage: coverageOf(
        rank.checked,
        rank.expected || null,
        "Média das palavras monitoradas encontradas; não é a posição média do Search Console.",
      ),
    }),
    card({
      key: "gsc_average_position",
      label: "Posição média no Search Console",
      value: gscTotals.averagePosition,
      previous: gscPrevHasBase ? gscPrev.averagePosition : null,
      unit: "position",
      measure: "estimate",
      source: "google_search_console",
      asOf: gsc.status === "ok" ? filters.endDate : null,
      coverage: gscCoverage,
    }),
    card({
      key: "gsc_clicks",
      label: "Cliques orgânicos",
      value: gsc.status === "ok" && gscRows.length ? gscTotals.clicks : null,
      previous: gscPrevHasBase ? gscPrev.clicks : null,
      unit: "count",
      measure: "clicks",
      source: "google_search_console",
      asOf: gsc.status === "ok" ? filters.endDate : null,
      coverage: gscCoverage,
    }),
    card({
      key: "gsc_impressions",
      label: "Impressões orgânicas",
      value:
        gsc.status === "ok" && gscRows.length ? gscTotals.impressions : null,
      previous: gscPrevHasBase ? gscPrev.impressions : null,
      unit: "count",
      measure: "impressions",
      source: "google_search_console",
      asOf: gsc.status === "ok" ? filters.endDate : null,
      coverage: gscCoverage,
    }),
    card({
      key: "ga4_organic_sessions",
      label: "Sessões orgânicas",
      value: sessions,
      previous: sessionsBefore,
      unit: "count",
      measure: "sessions",
      source: "google_analytics",
      asOf: ga4Data ? filters.endDate : null,
      coverage:
        ga4.status !== "ok"
          ? unavailable(ga4.status)
          : coverageOf(
              sessions === null ? 0 : 1,
              1,
              "Sessões do Google Analytics; não filtradas por dispositivo ou mercado.",
            ),
    }),
    card({
      key: "referring_domains",
      label: "Domínios de referência",
      value: backlinksNow?.referringDomains ?? null,
      previous: backlinksBefore?.referringDomains ?? null,
      unit: "count",
      measure: "count",
      source: "backlinks_snapshot",
      asOf: backlinksNow?.capturedAt ?? null,
      coverage: coverageOf(backlinksNow ? 1 : 0, 1),
    }),
  ];

  return {
    period: {
      startDate: filters.startDate,
      endDate: filters.endDate,
      previousStartDate: day(period.previousStart),
      previousEndDate: day(period.previousEnd),
    },
    cards,
    series: {
      aiVisibility: ai.series,
      rankBands: rank.series,
    },
    snapshots: {
      positionBands: rank.snapshot,
      backlinks: backlinksNow
        ? {
            asOf: backlinksNow.capturedAt,
            backlinks: backlinksNow.backlinks,
            referringDomains: backlinksNow.referringDomains,
          }
        : null,
    },
    countries: gscCountries(gscRows).map((row) => ({
      country: row.country,
      clicks: row.clicks,
      impressions: row.impressions,
      ctr: row.ctr === null ? null : round1(row.ctr * 100),
      averagePosition: row.averagePosition,
    })),
    aiMarkets: ai.markets,
    aiEngines: ai.engines,
    citedSources: { distinctUrls: ai.distinctUrls, domains: ai.domains },
  };
}

export const SearchOverviewService = { getOverview };
