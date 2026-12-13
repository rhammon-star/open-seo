import {
  GscNotConnectedError,
  GscService,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import type { GscPerformanceFilter } from "@/server/features/gsc/searchAnalytics";
import { toRankTrackingTimestamp } from "@/server/features/rank-tracking/rankTrackingTimestamps";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { AppError } from "@/server/lib/errors";
import {
  CannibalizationRepository,
  type CannibalizationConfigRow,
} from "@/server/features/cannibalization/repositories/CannibalizationRepository";
import { analyzeCannibalization } from "@/server/features/cannibalization/services/CannibalizationAnalysis";
import {
  getCannibalizationLookbackDays,
  getGscCountryCode,
} from "@/shared/cannibalization";
import type {
  CannibalizationClassification,
  CannibalizationDateRange,
  CannibalizationDeviceFilter,
  CannibalizationGscStatus,
  CannibalizationMarket,
  CannibalizationReport,
  CannibalizationSeverity,
} from "@/types/schemas/cannibalization";

const GSC_MAX_APP_ROW_LIMIT = 25000;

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

function resolveCountryKeys(
  configs: CannibalizationConfigRow[],
  fallbackLocationCode: number,
): string[] {
  if (configs.length === 0) {
    return [getGscCountryCode(fallbackLocationCode) ?? "*"];
  }
  const keys = new Set<string>();
  for (const config of configs) {
    keys.add(getGscCountryCode(config.locationCode) ?? "*");
  }
  return [...keys];
}

function buildGscFiltersForCountry(
  countryKey: string,
  device: CannibalizationDeviceFilter,
): GscPerformanceFilter[] {
  const filters: GscPerformanceFilter[] = [];
  if (countryKey !== "*") {
    filters.push({
      dimension: "country",
      operator: "equals",
      expression: countryKey,
    });
  }
  if (device !== "all") {
    filters.push({
      dimension: "device",
      operator: "equals",
      expression: device.toUpperCase(),
    });
  }
  return filters;
}

async function getReport(input: {
  projectId: string;
  projectMarket: {
    domain: string | null;
    locationCode: number;
    languageCode: string;
  };
  configId?: string;
  device: CannibalizationDeviceFilter;
  dateRange?: CannibalizationDateRange;
  queryFilter?: string;
  urlFilter?: string;
  classification?: CannibalizationClassification;
  severity?: CannibalizationSeverity;
  limit: number;
}): Promise<CannibalizationReport> {
  const dateRange = input.dateRange ?? "last_3_months";
  const lookbackDays = getCannibalizationLookbackDays(dateRange);
  const allConfigs = await CannibalizationRepository.getActiveConfigsForProject(
    input.projectId,
  );

  let selectedConfigs = allConfigs;
  if (input.configId) {
    const matched = allConfigs.find((c) => c.id === input.configId);
    if (!matched) {
      throw new AppError(
        "NOT_FOUND",
        "Configuração de rank-tracking não encontrada para este projeto.",
      );
    }
    selectedConfigs = [matched];
  }

  const selectedConfigIds = selectedConfigs.map((c) => c.id);
  const sinceTimestamp = toRankTrackingTimestamp(
    new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000),
  );

  const [trackedKeywords, rankSnapshots] = await Promise.all([
    CannibalizationRepository.getTrackedKeywordsForConfigs(selectedConfigIds),
    CannibalizationRepository.getCompletedSnapshotsForProjectSince(
      input.projectId,
      selectedConfigIds,
      sinceTimestamp,
    ),
  ]);

  const countryKeys = resolveCountryKeys(
    selectedConfigs,
    input.projectMarket.locationCode,
  );

  let gscRowsByCountry: Map<string, GscSearchAnalyticsRow[]> | null = null;
  let gscStatus: CannibalizationGscStatus = {
    connected: false,
    reason: "not_connected",
    siteUrl: null,
    range: null,
  };
  let hitGscRowCeiling = false;

  try {
    const responses = await Promise.all(
      countryKeys.map(async (countryKey) => {
        const result = await GscService.getPerformance({
          projectId: input.projectId,
          dateRange,
          type: "web",
          dimensions: ["query", "page", "device"],
          filters: buildGscFiltersForCountry(countryKey, input.device),
          rowLimit: GSC_MAX_APP_ROW_LIMIT,
        });
        return { countryKey, result };
      }),
    );

    gscRowsByCountry = new Map();
    for (const { countryKey, result } of responses) {
      if (result.rows.length >= GSC_MAX_APP_ROW_LIMIT) {
        hitGscRowCeiling = true;
      }
      gscRowsByCountry.set(countryKey, result.rows);
    }

    const firstResult = responses[0]?.result;
    gscStatus = {
      connected: true,
      reason: "connected",
      siteUrl: firstResult?.siteUrl ?? null,
      range: firstResult
        ? {
            startDate: firstResult.request.startDate,
            endDate: firstResult.request.endDate,
          }
        : null,
    };
  } catch (error) {
    if (error instanceof GscNotConnectedError) {
      gscStatus = {
        connected: false,
        reason: "not_connected",
        siteUrl: null,
        range: null,
      };
    } else if (isExpectedGrantFailure(error)) {
      gscStatus = {
        connected: false,
        reason: "grant_error",
        siteUrl: null,
        range: null,
      };
    } else {
      throw error;
    }
  }

  const report = analyzeCannibalization({
    projectId: input.projectId,
    dateRange,
    configs: selectedConfigs,
    trackedKeywords,
    rankSnapshots,
    gscRowsByCountry,
    gscStatus,
    fallbackProjectMarket: {
      domain: input.projectMarket.domain ?? "",
      locationCode: input.projectMarket.locationCode,
      languageCode: input.projectMarket.languageCode,
    },
    filters: {
      configId: input.configId,
      device: input.device,
      queryFilter: input.queryFilter,
      urlFilter: input.urlFilter,
      classification: input.classification,
      severity: input.severity,
      limit: input.limit,
    },
  });

  if (hitGscRowCeiling) {
    report.limitations.push(
      `A consulta ao GSC atingiu o limite de ${GSC_MAX_APP_ROW_LIMIT.toLocaleString("pt-BR")} linhas por mercado; consultas de cauda longa podem não aparecer.`,
    );
  }

  return {
    ...report,
    markets: allConfigs.map(toMarket),
  };
}

export const CannibalizationService = {
  getReport,
};
