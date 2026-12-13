import { sort } from "remeda";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { CompetitorHistoryOverviewRepository } from "@/server/features/competitorHistory/CompetitorHistoryOverviewRepository";
import {
  CompetitorHistoryRepository,
  type SeriesPointInsert,
} from "@/server/features/competitorHistory/CompetitorHistoryRepository";
import {
  diffSeriesPoints,
  type SeriesPoint,
} from "@/server/features/competitorHistory/competitorChanges";
import { KeywordGapService } from "@/server/features/keywordGap/services/KeywordGapService";
import { resolveLabsMarket } from "@/shared/keyword-locations";
import { normalizeGapDomain, normalizeGapKeyword } from "@/shared/keywordGap";
import type {
  CompetitorDomainOption,
  CompetitorSeriesChange,
  CompetitorSeriesOverview,
  CompetitorSeriesStatus,
} from "@/types/schemas/competitorHistory";
import type {
  KeywordGapCell,
  KeywordGapCellStatus,
  KeywordGapDevice,
  KeywordGapReport,
} from "@/types/schemas/keywordGap";

const STATUS_BY_CELL: Record<KeywordGapCellStatus, CompetitorSeriesStatus> = {
  ranked: "ranked",
  proven_absent: "not_ranked",
  incomplete_sample: "collection_failed",
};

type ProjectScopeContext = BillingCustomerContext & {
  projectId: string;
  project: {
    domain: string | null;
    locationCode: number;
    languageCode: string;
  };
};

type CaptureInput = {
  context: ProjectScopeContext;
  targetDomain?: string;
  competitorDomains?: string[];
  locationCode?: number;
  languageCode?: string;
  device: KeywordGapDevice;
  capturedDate?: string;
  includeTrackerHistory?: boolean;
  limit: number;
};

function reportToRows(
  report: KeywordGapReport,
  capturedDate: string,
): SeriesPointInsert[] {
  const rows: SeriesPointInsert[] = [];
  const languageCode = report.languageCode.trim().toLowerCase();
  const add = (
    domain: string,
    keyword: string,
    cell: Pick<KeywordGapCell, "status" | "position" | "url" | "source">,
  ) => {
    const normalizedDomain = normalizeGapDomain(domain);
    const normalizedKeyword = normalizeGapKeyword(keyword);
    if (!normalizedDomain || !normalizedKeyword) return;
    rows.push({
      domain: normalizedDomain,
      keyword: keyword.trim(),
      normalizedKeyword,
      locationCode: report.locationCode,
      languageCode,
      device: report.device,
      capturedDate,
      status: STATUS_BY_CELL[cell.status],
      position: cell.position,
      url: cell.url,
      source: cell.source ?? "unknown",
    });
  };
  for (const item of report.items) {
    if (report.targetDomain) {
      add(report.targetDomain, item.keyword, {
        status: item.targetStatus,
        position: item.targetPosition,
        url: item.targetUrl,
        source: item.targetSource,
      });
    }
    for (const cell of item.rivals) add(cell.domain, item.keyword, cell);
  }
  return rows;
}

/**
 * Persists an already-obtained 021 keyword gap report as a dated snapshot
 * without repeating any external lookups.
 */
async function saveFromGapReport(input: {
  projectId: string;
  report: KeywordGapReport;
  capturedDate?: string;
}) {
  const capturedDate =
    input.capturedDate ?? new Date().toISOString().slice(0, 10);
  const rows = reportToRows(input.report, capturedDate);
  const storedPoints = await CompetitorHistoryRepository.upsertPoints(
    input.projectId,
    rows,
  );
  return { capturedDate, storedPoints };
}

/**
 * Reuses compatible national rank-tracking history already stored for the
 * project's target and rival domains in the same market and device.
 */
async function syncTrackerHistory(input: {
  projectId: string;
  domains: string[];
  locationCode: number;
  languageCode: string;
  device: KeywordGapDevice;
}) {
  const rows =
    await CompetitorHistoryRepository.listCompatibleTrackerHistory(input);
  const storedPoints = await CompetitorHistoryRepository.upsertPoints(
    input.projectId,
    rows,
  );
  const dates = sort(
    [...new Set(rows.map((row) => row.capturedDate))],
    (a, b) => a.localeCompare(b),
  );
  return { storedPoints, dates };
}

/**
 * Reuses already-obtained 021 comparison data (cached DataForSEO, free GSC,
 * rank tracking) and compatible tracker history to store dated comparable
 * series points. Never triggers paid DataForSEO fetches.
 */
async function capture(input: CaptureInput) {
  const report = await KeywordGapService.getGapReport({
    context: input.context,
    targetDomain: input.targetDomain,
    competitorDomains: input.competitorDomains,
    locationCode: input.locationCode,
    languageCode: input.languageCode,
    device: input.device,
    gapFilter: "all",
    minWeakDelta: 5,
    allowDataforseoFetch: false,
    limit: input.limit,
  });

  const capturedDate =
    input.capturedDate ?? new Date().toISOString().slice(0, 10);
  const { storedPoints } = await saveFromGapReport({
    projectId: input.context.projectId,
    report,
    capturedDate,
  });

  let trackerPointsStored = 0;
  if (input.includeTrackerHistory !== false) {
    const domains = [
      ...(report.targetDomain ? [report.targetDomain] : []),
      ...report.competitorDomains,
    ];
    const synced = await syncTrackerHistory({
      projectId: input.context.projectId,
      domains,
      locationCode: report.locationCode,
      languageCode: report.languageCode,
      device: report.device,
    });
    trackerPointsStored = synced.storedPoints;
  }

  return {
    capturedDate,
    storedPoints,
    trackerPointsStored,
    locationCode: report.locationCode,
    languageCode: report.languageCode,
    device: report.device,
  };
}

async function getOverview(input: {
  projectId: string;
  projectDefaults?: {
    domain?: string | null;
    locationCode: number;
    languageCode: string;
  };
  locationCode?: number;
  languageCode?: string;
  device: KeywordGapDevice;
}): Promise<CompetitorSeriesOverview> {
  const market = resolveLabsMarket(
    {
      locationCode: input.locationCode,
      languageCode: input.languageCode,
    },
    input.projectDefaults ?? {
      locationCode: input.locationCode ?? 2840,
      languageCode: input.languageCode ?? "en",
    },
  );
  const targetDomain = normalizeGapDomain(input.projectDefaults?.domain);

  const [dates, seriesDomains, savedCompetitors, termGroups] =
    await Promise.all([
      CompetitorHistoryOverviewRepository.listCapturedDates({
        projectId: input.projectId,
        locationCode: market.locationCode,
        languageCode: market.languageCode,
        device: input.device,
      }),
      CompetitorHistoryOverviewRepository.listSeriesDomains({
        projectId: input.projectId,
        locationCode: market.locationCode,
        languageCode: market.languageCode,
        device: input.device,
      }),
      CompetitorHistoryOverviewRepository.listProjectCompetitors(
        input.projectId,
      ),
      CompetitorHistoryOverviewRepository.listTermGroups(input.projectId),
    ]);

  const byDomain = new Map<string, CompetitorDomainOption>();
  if (targetDomain) {
    byDomain.set(targetDomain, {
      domain: targetDomain,
      isTarget: true,
      label: null,
    });
  }
  for (const rival of savedCompetitors) {
    const normalized = normalizeGapDomain(rival.domain);
    if (!normalized) continue;
    byDomain.set(normalized, {
      domain: normalized,
      isTarget: normalized === targetDomain,
      label: rival.name,
    });
  }
  for (const rawDomain of seriesDomains) {
    const normalized = normalizeGapDomain(rawDomain);
    if (!normalized || byDomain.has(normalized)) continue;
    byDomain.set(normalized, {
      domain: normalized,
      isTarget: normalized === targetDomain,
      label: null,
    });
  }

  const domains = sort([...byDomain.values()], (a, b) => {
    if (a.isTarget !== b.isTarget) return a.isTarget ? -1 : 1;
    return a.domain.localeCompare(b.domain);
  });

  return {
    locationCode: market.locationCode,
    languageCode: market.languageCode,
    device: input.device,
    targetDomain,
    dates,
    domains,
    termGroups,
  };
}

async function getChanges(input: {
  projectId: string;
  projectDefaults?: {
    locationCode: number;
    languageCode: string;
  };
  fromDate: string;
  toDate: string;
  locationCode?: number;
  languageCode?: string;
  device: KeywordGapDevice;
  domains?: string[];
  tagId?: string;
  limit: number;
}): Promise<CompetitorSeriesChange[]> {
  const market = resolveLabsMarket(
    {
      locationCode: input.locationCode,
      languageCode: input.languageCode,
    },
    input.projectDefaults ?? {
      locationCode: input.locationCode ?? 2840,
      languageCode: input.languageCode ?? "en",
    },
  );

  const allowedKeywords = input.tagId
    ? await CompetitorHistoryOverviewRepository.listTagNormalizedKeywords(
        input.projectId,
        input.tagId,
      )
    : null;
  if (allowedKeywords && allowedKeywords.size === 0) return [];

  const rows = await CompetitorHistoryRepository.listPoints({
    projectId: input.projectId,
    locationCode: market.locationCode,
    languageCode: market.languageCode,
    device: input.device,
    dates: [input.fromDate, input.toDate],
    domains: input.domains,
  });
  const filteredRows = allowedKeywords
    ? rows.filter((row) => allowedKeywords.has(row.normalizedKeyword))
    : rows;
  const toPoints = (date: string): SeriesPoint[] =>
    filteredRows.filter((row) => row.capturedDate === date);
  return diffSeriesPoints(
    toPoints(input.fromDate),
    toPoints(input.toDate),
  ).slice(0, input.limit);
}

export const CompetitorHistoryService = {
  saveFromGapReport,
  syncTrackerHistory,
  capture,
  getOverview,
  getChanges,
};
