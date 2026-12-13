import { sort } from "remeda";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import type {
  CannibalizationConfigRow,
  CannibalizationRankSnapshotRow,
  CannibalizationTrackedKeywordRow,
} from "@/server/features/cannibalization/repositories/CannibalizationRepository";
import {
  indexGscRows,
  type GscIndexedEntry,
} from "@/server/features/cannibalization/services/aggregation";
import { diagnoseQuerySlice } from "@/server/features/cannibalization/services/diagnoseSlice";
import {
  computeHealthAndCoverage,
  getDevicesForConfig,
} from "@/server/features/cannibalization/services/healthMetrics";
import {
  getCannibalizationLookbackDays,
  getGscCountryCode,
  normalizeQueryText,
} from "@/shared/cannibalization";
import {
  type CannibalizationCaseStatus,
  type CannibalizationClassification,
  type CannibalizationDateRange,
  type CannibalizationDeviceFilter,
  type CannibalizationGscStatus,
  type CannibalizationMarket,
  type CannibalizationQueryDiagnostic,
  type CannibalizationReport,
  type CannibalizationSeverity,
  type CannibalizationSummary,
} from "@/types/schemas/cannibalization";

export type AnalyzeCannibalizationParams = {
  projectId: string;
  dateRange?: CannibalizationDateRange;
  configs: CannibalizationConfigRow[];
  trackedKeywords: CannibalizationTrackedKeywordRow[];
  rankSnapshots: CannibalizationRankSnapshotRow[];
  gscRowsByCountry: Map<string, GscSearchAnalyticsRow[]> | null;
  gscStatus: CannibalizationGscStatus;
  fallbackProjectMarket: {
    domain: string;
    locationCode: number;
    languageCode: string;
  };
  filters: {
    configId?: string;
    device: CannibalizationDeviceFilter;
    queryFilter?: string;
    urlFilter?: string;
    classification?: CannibalizationClassification;
    severity?: CannibalizationSeverity;
    caseStatus?: CannibalizationCaseStatus;
    limit: number;
  };
};

const CLASSIFICATION_PRIORITY: Record<CannibalizationClassification, number> = {
  probable_conflict: 0,
  duplication: 1,
  legitimate_variant: 2,
  inconclusive: 3,
};

const SEVERITY_PRIORITY: Record<CannibalizationSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function toMarket(config: CannibalizationConfigRow): CannibalizationMarket {
  return {
    configId: config.id,
    domain: config.domain,
    locationCode: config.locationCode,
    locationName: config.locationName,
    languageCode: config.languageCode,
    countryCodeAlpha3: getGscCountryCode(config.locationCode),
    devices: config.devices,
  };
}

function summarizeDiagnostics(
  diagnostics: CannibalizationQueryDiagnostic[],
): CannibalizationSummary {
  return diagnostics.reduce<CannibalizationSummary>(
    (acc, item) => {
      acc.totalAnalyzed += 1;
      if (item.classification === "probable_conflict") {
        acc.probableConflictCount += 1;
      } else if (item.classification === "duplication") {
        acc.duplicationCount += 1;
      } else if (item.classification === "legitimate_variant") {
        acc.legitimateVariantCount += 1;
      } else {
        acc.inconclusiveCount += 1;
      }
      if (item.isHypothesis) acc.hypothesisCount += 1;
      return acc;
    },
    {
      totalAnalyzed: 0,
      probableConflictCount: 0,
      duplicationCount: 0,
      legitimateVariantCount: 0,
      inconclusiveCount: 0,
      hypothesisCount: 0,
    },
  );
}

export type ComputedCannibalizationAnalysis = {
  projectId: string;
  dateRange: CannibalizationDateRange;
  lookbackDays: number;
  gscStatus: CannibalizationGscStatus;
  markets: CannibalizationMarket[];
  selectedConfigId: string | null;
  summary: CannibalizationSummary;
  health: CannibalizationReport["health"];
  coverage: CannibalizationReport["coverage"];
  baseDiagnostics: CannibalizationQueryDiagnostic[];
  singleUrlGscDiagnostics: CannibalizationQueryDiagnostic[];
  baseLimitations: string[];
};

export function computeCannibalizationAnalysis(
  params: AnalyzeCannibalizationParams,
): ComputedCannibalizationAnalysis {
  const {
    projectId,
    dateRange = "last_3_months",
    configs,
    trackedKeywords,
    rankSnapshots,
    gscRowsByCountry,
    gscStatus,
    fallbackProjectMarket,
    filters,
  } = params;

  const lookbackDays = getCannibalizationLookbackDays(dateRange);
  const markets = configs.map(toMarket);
  const gscConnected = gscStatus.connected && gscRowsByCountry !== null;
  const indexedGscByCountry = new Map<string, Map<string, GscIndexedEntry>>();
  if (gscRowsByCountry) {
    for (const [country, rows] of gscRowsByCountry.entries()) {
      indexedGscByCountry.set(country, indexGscRows(rows));
    }
  }

  const snapshotsByKey = new Map<string, CannibalizationRankSnapshotRow[]>();
  for (const snap of rankSnapshots) {
    const key = `${snap.configId}::${normalizeQueryText(snap.keyword)}::${snap.device}`;
    const list = snapshotsByKey.get(key) ?? [];
    list.push(snap);
    snapshotsByKey.set(key, list);
  }

  const keywordsByConfig = new Map<
    string,
    CannibalizationTrackedKeywordRow[]
  >();
  for (const kw of trackedKeywords) {
    const list = keywordsByConfig.get(kw.configId) ?? [];
    list.push(kw);
    keywordsByConfig.set(kw.configId, list);
  }

  const baseDiagnostics: CannibalizationQueryDiagnostic[] = [];
  const singleUrlGscDiagnostics: CannibalizationQueryDiagnostic[] = [];
  const coveredGscKeys = new Set<string>();

  for (const config of configs) {
    const market = toMarket(config);
    const countryKey = market.countryCodeAlpha3 ?? "*";
    const gscCountryIndex =
      indexedGscByCountry.get(countryKey) ?? indexedGscByCountry.get("*");

    for (const kw of keywordsByConfig.get(config.id) ?? []) {
      const normalizedKw = normalizeQueryText(kw.keyword);
      for (const device of getDevicesForConfig(
        config.devices,
        filters.device,
      )) {
        const gscLookupKey = `${normalizedKw}::${device}`;
        coveredGscKeys.add(`${countryKey}::${gscLookupKey}`);
        baseDiagnostics.push(
          diagnoseQuerySlice({
            id: `${config.id}:${device}:${normalizedKw}`,
            query: kw.keyword,
            market,
            device,
            lookbackDays,
            gscConnected,
            gscUrls: gscCountryIndex?.get(gscLookupKey)?.urls ?? [],
            rankSnapshots:
              snapshotsByKey.get(`${config.id}::${normalizedKw}::${device}`) ??
              [],
          }),
        );
      }
    }
  }

  if (gscConnected && gscRowsByCountry) {
    const fallbackMarket: CannibalizationMarket = markets[0] ?? {
      configId: null,
      domain: fallbackProjectMarket.domain,
      locationCode: fallbackProjectMarket.locationCode,
      locationName: null,
      languageCode: fallbackProjectMarket.languageCode,
      countryCodeAlpha3: getGscCountryCode(fallbackProjectMarket.locationCode),
      devices: "both",
    };

    for (const [countryKey, gscCountryIndex] of indexedGscByCountry.entries()) {
      const market =
        markets.find((m) => (m.countryCodeAlpha3 ?? "*") === countryKey) ??
        fallbackMarket;
      for (const [gscLookupKey, gscEntry] of gscCountryIndex.entries()) {
        if (coveredGscKeys.has(`${countryKey}::${gscLookupKey}`)) continue;
        if (filters.device !== "all" && gscEntry.device !== filters.device)
          continue;

        const diagnostics =
          gscEntry.urls.length >= 2 ? baseDiagnostics : singleUrlGscDiagnostics;
        diagnostics.push(
          diagnoseQuerySlice({
            id: `gsc:${countryKey}:${gscEntry.device}:${gscEntry.normalizedQuery}`,
            query: gscEntry.displayQuery,
            market,
            device: gscEntry.device,
            lookbackDays,
            gscConnected,
            gscUrls: gscEntry.urls,
            rankSnapshots: [],
          }),
        );
      }
    }
  }

  const { health, coverage } = computeHealthAndCoverage({
    diagnostics: [...baseDiagnostics, ...singleUrlGscDiagnostics],
    indexedGscByCountry,
    trackedKeywords,
    configs,
    requestedDevice: filters.device,
  });

  const baseLimitations: string[] = [];
  if (!gscConnected) {
    baseLimitations.push(
      "Google Search Console não conectado ou sem autorização: todas as análises sem GSC são exibidas como hipótese sem cliques ou impressões estimados.",
    );
  }
  if (configs.length === 0) {
    baseLimitations.push(
      "Nenhuma configuração ativa de rank-tracking encontrada neste projeto; o cruzamento de alternância histórica e posições SERP por mercado/dispositivo fica indisponível.",
    );
  }
  if (configs.some((c) => c.locationName !== null)) {
    baseLimitations.push(
      "Mercados locais por cidade no rank-tracking são cruzados com o GSC no nível de país, pois a API do GSC não segmenta por cidade.",
    );
  }

  return {
    projectId,
    dateRange,
    lookbackDays,
    gscStatus,
    markets,
    selectedConfigId: filters.configId ?? null,
    summary: summarizeDiagnostics(baseDiagnostics),
    health,
    coverage,
    baseDiagnostics,
    singleUrlGscDiagnostics,
    baseLimitations,
  };
}

export function finalizeCannibalizationReport(
  computed: ComputedCannibalizationAnalysis,
  filters: AnalyzeCannibalizationParams["filters"],
): CannibalizationReport {
  const normalizedQueryFilter = filters.queryFilter
    ? normalizeQueryText(filters.queryFilter)
    : null;
  const normalizedUrlFilter = filters.urlFilter
    ? filters.urlFilter.trim().toLowerCase()
    : null;

  const tableCandidates =
    normalizedQueryFilter || normalizedUrlFilter
      ? [...computed.baseDiagnostics, ...computed.singleUrlGscDiagnostics]
      : computed.baseDiagnostics;

  const filtered = tableCandidates.filter((d) => {
    if (
      normalizedQueryFilter &&
      !normalizeQueryText(d.query).includes(normalizedQueryFilter)
    ) {
      return false;
    }
    if (
      normalizedUrlFilter &&
      !d.urls.some(
        (u) =>
          u.url.toLowerCase().includes(normalizedUrlFilter) ||
          u.normalizedUrl.toLowerCase().includes(normalizedUrlFilter),
      )
    ) {
      return false;
    }
    if (filters.classification && d.classification !== filters.classification) {
      return false;
    }
    if (filters.severity && d.severity !== filters.severity) {
      return false;
    }
    if (filters.caseStatus && d.caseState?.status !== filters.caseStatus) {
      return false;
    }
    return true;
  });

  const sorted = sort(
    filtered,
    (a, b) =>
      CLASSIFICATION_PRIORITY[a.classification] -
        CLASSIFICATION_PRIORITY[b.classification] ||
      SEVERITY_PRIORITY[a.severity] - SEVERITY_PRIORITY[b.severity] ||
      (b.metrics.gscTotalImpressions ?? -1) -
        (a.metrics.gscTotalImpressions ?? -1) ||
      b.metrics.rankTrackingSwitchCount - a.metrics.rankTrackingSwitchCount ||
      b.confidence.score - a.confidence.score ||
      a.query.localeCompare(b.query),
  );

  const limitations = [...computed.baseLimitations];
  if (sorted.length > filters.limit) {
    limitations.push(
      `Exibindo os primeiros ${filters.limit} resultados de ${sorted.length} combinações analisadas.`,
    );
  }

  return {
    projectId: computed.projectId,
    dateRange: computed.dateRange,
    lookbackDays: computed.lookbackDays,
    gscStatus: computed.gscStatus,
    markets: computed.markets,
    selectedConfigId: computed.selectedConfigId,
    summary: computed.summary,
    health: computed.health,
    coverage: computed.coverage,
    totalMatchingCount: sorted.length,
    items: sorted.slice(0, filters.limit),
    limitations,
  };
}

export function analyzeCannibalization(
  params: AnalyzeCannibalizationParams,
): CannibalizationReport {
  return finalizeCannibalizationReport(
    computeCannibalizationAnalysis(params),
    params.filters,
  );
}
