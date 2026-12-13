import { groupBy, groupByProp, sort } from "remeda";
import type { AiEngine } from "@/shared/ai-visibility";
import type {
  SearchOverviewCoverage,
  SearchOverviewPositionBands,
} from "@/types/schemas/searchOverview";

export const round1 = (value: number) => Math.round(value * 10) / 10;

export function change(current: number | null, previous: number | null) {
  return current === null || previous === null
    ? null
    : round1(current - previous);
}

export function coverageOf(
  observed: number,
  expected: number | null,
  note: string | null = null,
): SearchOverviewCoverage {
  if (observed === 0) return { status: "missing", observed, expected, note };
  const partial = expected !== null && observed < expected;
  return {
    status: partial ? "partial" : "complete",
    observed,
    expected,
    note,
  };
}

// ---------- AI answers ----------

export type AiObservationRow = {
  observationId: string;
  engine: AiEngine;
  status: "pending" | "completed" | "failed";
  hasAnswer: number;
  createdAt: string;
  locationCode: number;
  languageCode: string;
  mentioned: boolean | null;
  cited: boolean | null;
};
type AiSourceRow = {
  observationId: string;
  url: string;
  domain: string;
};

type Tally = { answers: number; mentions: number };

const isValid = (row: AiObservationRow) =>
  row.status === "completed" && row.hasAnswer === 1;

const visibility = (tally: Tally) =>
  tally.answers ? round1((tally.mentions / tally.answers) * 100) : null;

function tallyRows(rows: AiObservationRow[]): Tally {
  let mentions = 0;
  const valid = rows.filter(isValid);
  for (const row of valid) if (row.mentioned) mentions++;
  return { answers: valid.length, mentions };
}

/** Same page cited with or without fragment, tracking query or trailing slash. */
function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw.trim());
    url.hash = "";
    for (const key of url.searchParams.keys())
      if (/^utm_|^(gclid|fbclid)$/i.test(key)) url.searchParams.delete(key);
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.protocol}//${url.host.toLowerCase()}${path}${url.search}`;
  } catch {
    return raw.trim();
  }
}

export function summarizeAi(rows: AiObservationRow[], sources: AiSourceRow[]) {
  const total = tallyRows(rows);
  const validIds = new Set(
    rows.filter(isValid).map((row) => row.observationId),
  );
  // One citation per page per answer: duplicates inside an answer are noise.
  const seen = new Set<string>();
  const urls = new Set<string>();
  const domains = new Map<string, { urls: Set<string>; citations: number }>();
  for (const source of sources) {
    if (!validIds.has(source.observationId)) continue;
    const url = normalizeUrl(source.url);
    const key = `${source.observationId}|${url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    urls.add(url);
    const domain = source.domain
      .trim()
      .toLowerCase()
      .replace(/^www\./, "");
    const entry = domains.get(domain) ?? { urls: new Set(), citations: 0 };
    entry.urls.add(url);
    entry.citations++;
    domains.set(domain, entry);
  }
  const byEngine = groupByProp(rows, "engine");
  const byMarket = groupBy(
    rows,
    (row) => `${row.locationCode}|${row.languageCode}`,
  );
  const byDay = groupByProp(
    rows.map((row) => ({ ...row, day: row.createdAt.slice(0, 10) })),
    "day",
  );
  return {
    expected: rows.length,
    answers: total.answers,
    mentions: total.mentions,
    visibility: visibility(total),
    distinctUrls: urls.size,
    domains: sort(
      [...domains].map(([domain, entry]) => ({
        domain,
        urls: entry.urls.size,
        citations: entry.citations,
      })),
      (a, b) => b.citations - a.citations || a.domain.localeCompare(b.domain),
    ).slice(0, 10),
    engines: sort(
      Object.values(byEngine).flatMap((list) => {
        const first = list[0];
        if (!first) return [];
        const tally = tallyRows(list);
        return [
          {
            engine: first.engine,
            ...tally,
            visibility: visibility(tally),
          },
        ];
      }),
      (a, b) => a.engine.localeCompare(b.engine),
    ),
    markets: sort(
      Object.values(byMarket).map((list) => {
        const tally = tallyRows(list);
        const first = list[0];
        return {
          locationCode: first?.locationCode ?? 0,
          languageCode: first?.languageCode ?? "",
          ...tally,
          visibility: visibility(tally),
        };
      }),
      (a, b) => a.locationCode - b.locationCode,
    ),
    series: sort(
      Object.entries(byDay).map(([date, list]) => {
        const tally = tallyRows(list);
        return { date, ...tally, visibility: visibility(tally) };
      }),
      (a, b) => a.date.localeCompare(b.date),
    ),
    asOf: rows.reduce<string | null>(
      (latest, row) =>
        isValid(row) && (!latest || row.createdAt > latest)
          ? row.createdAt
          : latest,
      null,
    ),
  };
}

// ---------- Rank tracking ----------

type RankRunRow = {
  runId: string;
  configId: string;
  startedAt: string;
  keywordsTotal: number;
};
type RankSnapshotRow = {
  runId: string;
  trackingKeywordId: string;
  device: "desktop" | "mobile";
  position: number | null;
};

function emptyBands(): SearchOverviewPositionBands {
  return {
    top3: 0,
    top4to10: 0,
    top11to20: 0,
    over20: 0,
    notFound: 0,
    notChecked: 0,
  };
}

function addBands(
  target: SearchOverviewPositionBands,
  source: SearchOverviewPositionBands,
) {
  target.top3 += source.top3;
  target.top4to10 += source.top4to10;
  target.top11to20 += source.top11to20;
  target.over20 += source.over20;
  target.notFound += source.notFound;
  target.notChecked += source.notChecked;
}

function runDay(startedAt: string) {
  return startedAt.slice(0, 10);
}

/** Latest run of each config per day, so reruns never double count. */
function latestRunPerConfigDay(runs: RankRunRow[]) {
  const latest = new Map<string, RankRunRow>();
  for (const run of runs) {
    const key = `${run.configId}|${runDay(run.startedAt)}`;
    const current = latest.get(key);
    if (!current || run.startedAt > current.startedAt) latest.set(key, run);
  }
  return [...latest.values()];
}

/** Position of each keyword/device once per run, duplicates dropped. */
function classifyRun(run: RankRunRow, rows: RankSnapshotRow[]) {
  const bands = emptyBands();
  const positions: number[] = [];
  const keywords = new Set<string>();
  const seen = new Set<string>();
  for (const row of rows) {
    const key = `${row.trackingKeywordId}|${row.device}`;
    if (seen.has(key)) continue;
    seen.add(key);
    keywords.add(row.trackingKeywordId);
    const p = row.position;
    if (p === null) bands.notFound++;
    else if (p <= 3) bands.top3++;
    else if (p <= 10) bands.top4to10++;
    else if (p <= 20) bands.top11to20++;
    else bands.over20++;
    if (p !== null) positions.push(p);
  }
  // Missing rows are failed or skipped checks, never a loss of ranking.
  bands.notChecked = Math.max(0, run.keywordsTotal - keywords.size);
  return { bands, positions, checked: keywords.size };
}

export function summarizeRank(
  runs: RankRunRow[],
  snapshots: RankSnapshotRow[],
) {
  const rowsByRun = groupByProp(snapshots, "runId");
  const kept = latestRunPerConfigDay(runs);
  const perRun = kept.map((run) => ({
    run,
    ...classifyRun(run, rowsByRun[run.runId] ?? []),
  }));
  const days = groupByProp(
    perRun.map((entry) => ({ ...entry, day: runDay(entry.run.startedAt) })),
    "day",
  );
  const series = sort(
    Object.entries(days).map(([date, list]) => {
      const bands = emptyBands();
      for (const entry of list) addBands(bands, entry.bands);
      return { date, ...bands };
    }),
    (a, b) => a.date.localeCompare(b.date),
  );
  // Snapshot: newest run of every config, read as one reading.
  const newest = new Map<string, (typeof perRun)[number]>();
  for (const entry of perRun) {
    const current = newest.get(entry.run.configId);
    if (!current || entry.run.startedAt > current.run.startedAt)
      newest.set(entry.run.configId, entry);
  }
  const latest = [...newest.values()];
  const bands = emptyBands();
  const positions: number[] = [];
  let checked = 0;
  let expected = 0;
  for (const entry of latest) {
    addBands(bands, entry.bands);
    positions.push(...entry.positions);
    checked += entry.checked;
    expected += entry.run.keywordsTotal;
  }
  return {
    series,
    snapshot: latest.length
      ? {
          asOf: latest.reduce(
            (max, entry) =>
              entry.run.startedAt > max ? entry.run.startedAt : max,
            "",
          ),
          bands,
        }
      : null,
    averagePosition: positions.length
      ? round1(positions.reduce((a, b) => a + b, 0) / positions.length)
      : null,
    ranked: positions.length,
    checked,
    expected,
  };
}

// ---------- Search Console ----------

export type GscRow = {
  keys?: string[];
  clicks: number;
  impressions: number;
  position: number;
};

export function summarizeGsc(rows: GscRow[]) {
  let clicks = 0;
  let impressions = 0;
  let weighted = 0;
  for (const row of rows) {
    clicks += row.clicks;
    impressions += row.impressions;
    weighted += row.position * row.impressions;
  }
  return {
    clicks,
    impressions,
    ctr: impressions ? clicks / impressions : null,
    // Impression-weighted, like Search Console's own average position.
    averagePosition: impressions ? round1(weighted / impressions) : null,
  };
}

export function gscCountries(rows: GscRow[]) {
  const merged = new Map<string, GscRow[]>();
  for (const row of rows) {
    const country = (row.keys?.[0] ?? "").toLowerCase();
    if (!country) continue;
    merged.set(country, [...(merged.get(country) ?? []), row]);
  }
  return sort(
    [...merged].map(([country, list]) => ({ country, ...summarizeGsc(list) })),
    (a, b) => b.clicks - a.clicks || a.country.localeCompare(b.country),
  );
}
