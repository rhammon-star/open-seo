import { sortBy } from "remeda";
import {
  GscNotConnectedError,
  GscService,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import {
  resolveDateRange,
  type GscPerformanceFilter,
} from "@/server/features/gsc/searchAnalytics";
import { SeoHistoryRepository } from "@/server/features/seoHistory/repositories/SeoHistoryRepository";
import {
  buildCoverage,
  type SeoHistoryRow,
  type SeoHistorySource,
} from "@/shared/seoHistory";
import type { SeoHistoryInput } from "@/types/schemas/seoHistory";

// dimensions:["date"] devolve no máximo uma linha por dia (16 meses ≈ 490).
const GSC_DAILY_ROW_LIMIT = 600;

const GSC_LABEL = "Search Console (GSC)";
const RANK_LABEL = "Rastreamento de posições";
const AUDIT_LABEL = "Auditorias do site";

function isoDay(timestamp: string): string {
  return timestamp.slice(0, 10);
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
}

/** Variantes com e sem barra final, como o crawler pode ter gravado. */
function urlVariants(url: string): string[] {
  const trimmed = url.trim().replace(/#.*$/, "");
  const bare = trimmed.replace(/\/+$/, "");
  return [...new Set([trimmed, bare, `${bare}/`])];
}

function buildGscFilters(input: SeoHistoryInput): GscPerformanceFilter[] {
  const filters: GscPerformanceFilter[] = [];
  if (input.url)
    filters.push({
      dimension: "page",
      operator: "equals",
      expression: input.url,
    });
  if (input.term)
    filters.push({
      dimension: "query",
      operator: "equals",
      expression: input.term,
    });
  if (input.device)
    filters.push({
      dimension: "device",
      operator: "equals",
      expression: input.device,
    });
  if (input.country)
    filters.push({
      dimension: "country",
      operator: "equals",
      expression: input.country,
    });
  return filters;
}

function emptySource(
  key: SeoHistorySource["key"],
  label: string,
  status: SeoHistorySource["status"],
  note: string,
): SeoHistorySource {
  return { key, label, status, note, coverage: null };
}

/**
 * Séries do Search Console, ao vivo. O GSC omite dias sem impressões; esses
 * dias aparecem como lacuna, nunca como zero.
 */
async function loadGsc(
  input: SeoHistoryInput,
  range: { startDate: string; endDate: string },
  rows: Map<string, SeoHistoryRow>,
): Promise<SeoHistorySource> {
  try {
    const result = await GscService.getPerformance({
      projectId: input.projectId,
      startDate: range.startDate,
      endDate: range.endDate,
      type: "web",
      dimensions: ["date"],
      filters: buildGscFilters(input),
      rowLimit: GSC_DAILY_ROW_LIMIT,
    });
    const dates: string[] = [];
    for (const row of result.rows) {
      const date = row.keys?.[0];
      if (!date) continue;
      dates.push(date);
      getRow(rows, date).gsc = {
        clicks: row.clicks,
        impressions: row.impressions,
        ctr: row.ctr,
        position: row.position,
      };
    }
    const coverage = buildCoverage(dates, range);
    return {
      key: "gsc",
      label: GSC_LABEL,
      status: dates.length > 0 ? "available" : "no_data",
      note: "Dias sem impressões não são retornados pelo GSC e aparecem como lacuna.",
      coverage,
    };
  } catch (error) {
    if (
      error instanceof GscNotConnectedError ||
      isExpectedGrantFailure(error)
    ) {
      return emptySource(
        "gsc",
        GSC_LABEL,
        "not_connected",
        "Search Console não conectado a este projeto.",
      );
    }
    throw error;
  }
}

/** Posições coletadas; melhor posição do dia entre os snapshots que casam. */
async function loadRank(
  input: SeoHistoryInput,
  range: { startDate: string; endDate: string },
  rows: Map<string, SeoHistoryRow>,
): Promise<SeoHistorySource> {
  if (!input.term && !input.url) {
    return emptySource(
      "rank",
      RANK_LABEL,
      "needs_filter",
      "Informe um termo ou uma URL para ver posições coletadas.",
    );
  }
  if (input.country || input.device === "TABLET") {
    return emptySource(
      "rank",
      RANK_LABEL,
      "not_applicable",
      input.country
        ? "O rastreamento de posições não é filtrável por país neste histórico."
        : "O rastreamento de posições cobre apenas desktop e celular.",
    );
  }
  const device = input.device
    ? input.device === "DESKTOP"
      ? "desktop"
      : "mobile"
    : undefined;
  const snapshots = await SeoHistoryRepository.listRankSnapshots({
    projectId: input.projectId,
    startDate: range.startDate,
    term: input.term,
    device,
  });
  const wanted = input.url ? normalizeUrl(input.url) : null;
  const bestByDate = new Map<
    string,
    { position: number | null; url: string | null }
  >();
  for (const snap of snapshots) {
    const date = isoDay(snap.checkedAt);
    if (date > range.endDate) continue;
    if (wanted && (!snap.url || normalizeUrl(snap.url) !== wanted)) continue;
    const current = bestByDate.get(date);
    if (
      !current ||
      (snap.position !== null &&
        (current.position === null || snap.position < current.position))
    ) {
      bestByDate.set(date, { position: snap.position, url: snap.url });
    }
  }
  for (const [date, value] of bestByDate) getRow(rows, date).rank = value;
  return {
    key: "rank",
    label: RANK_LABEL,
    status: bestByDate.size > 0 ? "available" : "no_data",
    note: "Só há dados a partir da primeira coleta; posição vazia significa fora do topo verificado.",
    coverage: buildCoverage(bestByDate.keys(), range),
  };
}

/** Estado da página em cada auditoria concluída. Requer a URL. */
async function loadAudit(
  input: SeoHistoryInput,
  range: { startDate: string; endDate: string },
  rows: Map<string, SeoHistoryRow>,
): Promise<SeoHistorySource> {
  if (!input.url) {
    return emptySource(
      "audit",
      AUDIT_LABEL,
      "needs_filter",
      "Informe uma URL para ver o histórico de auditorias.",
    );
  }
  const history = await SeoHistoryRepository.listAuditPageHistory({
    projectId: input.projectId,
    startDate: range.startDate,
    urls: urlVariants(input.url),
  });
  const dates: string[] = [];
  for (const item of history) {
    const date = isoDay(item.completedAt);
    if (date > range.endDate) continue;
    dates.push(date);
    getRow(rows, date).audit = {
      statusCode: item.statusCode,
      title: item.title,
      isIndexable: item.isIndexable,
      wordCount: item.wordCount,
    };
  }
  return {
    key: "audit",
    label: AUDIT_LABEL,
    status: dates.length > 0 ? "available" : "no_data",
    note: "Um ponto por auditoria concluída que rastreou a URL; não varia por termo, país ou dispositivo.",
    coverage: buildCoverage(dates, range),
  };
}

function getRow(rows: Map<string, SeoHistoryRow>, date: string): SeoHistoryRow {
  let row = rows.get(date);
  if (!row) {
    row = { date, gsc: null, rank: null, audit: null };
    rows.set(date, row);
  }
  return row;
}

async function getHistory(input: SeoHistoryInput) {
  const range = resolveDateRange({ dateRange: input.dateRange });
  const rows = new Map<string, SeoHistoryRow>();
  const sources = await Promise.all([
    loadGsc(input, range, rows),
    loadRank(input, range, rows),
    loadAudit(input, range, rows),
  ]);
  return {
    range,
    sources,
    // Só datas com dado real em alguma fonte; nada de zeros fabricados.
    rows: sortBy([...rows.values()], (row) => row.date),
  };
}

export const SeoHistoryService = { getHistory };
