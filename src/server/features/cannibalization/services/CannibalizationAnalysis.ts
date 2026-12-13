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
  getGscCountryCode,
  normalizeQueryText,
} from "@/shared/cannibalization";
import {
  CANNIBALIZATION_LOOKBACK_DAYS,
  type CannibalizationClassification,
  type CannibalizationDeviceFilter,
  type CannibalizationGscStatus,
  type CannibalizationMarket,
  type CannibalizationQueryDiagnostic,
  type CannibalizationReport,
  type CannibalizationSummary,
} from "@/types/schemas/cannibalization";

export type AnalyzeCannibalizationParams = {
  projectId: string;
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
    classification?: CannibalizationClassification;
    limit: number;
  };
};

const CLASSIFICATION_PRIORITY: Record<CannibalizationClassification, number> = {
  probable_conflict: 0,
  duplication: 1,
  legitimate_variant: 2,
  inconclusive: 3,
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

function getDevicesForConfig(
  configDevices: "both" | "desktop" | "mobile",
  requestedDevice: CannibalizationDeviceFilter,
): Array<"desktop" | "mobile"> {
  const available: Array<"desktop" | "mobile"> =
    configDevices === "both" ? ["desktop", "mobile"] : [configDevices];
  return requestedDevice === "all"
    ? available
    : available.filter((d) => d === requestedDevice);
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

export function analyzeCannibalization(
  params: AnalyzeCannibalizationParams,
): CannibalizationReport {
  const {
    projectId,
    configs,
    trackedKeywords,
    rankSnapshots,
    gscRowsByCountry,
    gscStatus,
    fallbackProjectMarket,
    filters,
  } = params;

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

  const normalizedQueryFilter = filters.queryFilter
    ? normalizeQueryText(filters.queryFilter)
    : null;
  const diagnostics: CannibalizationQueryDiagnostic[] = [];
  const coveredGscKeys = new Set<string>();

  for (const config of configs) {
    const market = toMarket(config);
    const countryKey = market.countryCodeAlpha3 ?? "*";
    const gscCountryIndex =
      indexedGscByCountry.get(countryKey) ?? indexedGscByCountry.get("*");

    for (const kw of keywordsByConfig.get(config.id) ?? []) {
      const normalizedKw = normalizeQueryText(kw.keyword);
      if (
        normalizedQueryFilter &&
        !normalizedKw.includes(normalizedQueryFilter)
      ) {
        continue;
      }
      for (const device of getDevicesForConfig(
        config.devices,
        filters.device,
      )) {
        const gscLookupKey = `${normalizedKw}::${device}`;
        coveredGscKeys.add(`${countryKey}::${gscLookupKey}`);
        diagnostics.push(
          diagnoseQuerySlice({
            id: `${config.id}:${device}:${normalizedKw}`,
            query: kw.keyword,
            market,
            device,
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
        if (
          normalizedQueryFilter &&
          !gscEntry.normalizedQuery.includes(normalizedQueryFilter)
        ) {
          continue;
        }
        if (!normalizedQueryFilter && gscEntry.urls.length < 2) continue;

        diagnostics.push(
          diagnoseQuerySlice({
            id: `gsc:${countryKey}:${gscEntry.device}:${gscEntry.normalizedQuery}`,
            query: gscEntry.displayQuery,
            market,
            device: gscEntry.device,
            gscConnected,
            gscUrls: gscEntry.urls,
            rankSnapshots: [],
          }),
        );
      }
    }
  }

  const filtered = filters.classification
    ? diagnostics.filter((d) => d.classification === filters.classification)
    : diagnostics;
  const sorted = sort(
    filtered,
    (a, b) =>
      CLASSIFICATION_PRIORITY[a.classification] -
        CLASSIFICATION_PRIORITY[b.classification] ||
      (b.metrics.gscTotalImpressions ?? -1) -
        (a.metrics.gscTotalImpressions ?? -1) ||
      b.metrics.rankTrackingSwitchCount - a.metrics.rankTrackingSwitchCount ||
      b.confidence.score - a.confidence.score ||
      a.query.localeCompare(b.query),
  );

  const limitations: string[] = [];
  if (!gscConnected) {
    limitations.push(
      "Google Search Console não conectado ou sem autorização: todas as análises sem GSC são exibidas como hipótese sem cliques ou impressões estimados.",
    );
  }
  if (configs.length === 0) {
    limitations.push(
      "Nenhuma configuração ativa de rank-tracking encontrada neste projeto; o cruzamento de alternância histórica e posições SERP por mercado/dispositivo fica indisponível.",
    );
  }
  if (configs.some((c) => c.locationName !== null)) {
    limitations.push(
      "Mercados locais por cidade no rank-tracking são cruzados com o GSC no nível de país, pois a API do GSC não segmenta por cidade.",
    );
  }
  if (sorted.length > filters.limit) {
    limitations.push(
      `Exibindo os primeiros ${filters.limit} resultados de ${sorted.length} combinações analisadas.`,
    );
  }

  return {
    projectId,
    lookbackDays: CANNIBALIZATION_LOOKBACK_DAYS,
    gscStatus,
    markets,
    selectedConfigId: filters.configId ?? null,
    summary: summarizeDiagnostics(diagnostics),
    items: sorted.slice(0, filters.limit),
    limitations,
  };
}
