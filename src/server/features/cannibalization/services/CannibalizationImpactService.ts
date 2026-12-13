import type { GscPerformanceFilter } from "@/server/features/gsc/searchAnalytics";
import {
  GscNotConnectedError,
  GscService,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import { toRankTrackingTimestamp } from "@/server/features/rank-tracking/rankTrackingTimestamps";
import { AppError } from "@/server/lib/errors";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { CannibalizationHistoryRepository } from "@/server/features/cannibalization/repositories/CannibalizationHistoryRepository";
import { CannibalizationRepository } from "@/server/features/cannibalization/repositories/CannibalizationRepository";
import { toMarketFromCaseRow } from "@/server/features/cannibalization/services/CannibalizationHistoryQueries";
import { isInterventionReview } from "@/server/features/cannibalization/services/CannibalizationHistorySync";
import { buildImpactWindowComparison } from "@/server/features/cannibalization/services/CannibalizationImpactAnalysis";
import {
  IMPACT_GSC_DATA_LAG_DAYS,
  IMPACT_HORIZONS,
  addUtcDays,
  buildImpactWindowBounds,
  extractGscUrlsForCase,
  selectImpactIntervention,
} from "@/server/features/cannibalization/services/CannibalizationImpactWindows";
import type {
  CannibalizationCaseImpactReport,
  CannibalizationImpactInterventionOption,
} from "@/shared/cannibalization";
import type {
  CannibalizationDevice,
  CannibalizationGscStatus,
} from "@/types/schemas/cannibalization";

const GSC_MAX_APP_ROW_LIMIT = 25000;
const IMPACT_DISCLAIMER =
  "Correlação temporal não implica causalidade: variações de cliques, impressões, posição ou URL vencedora após a intervenção podem refletir sazonalidade, atualizações do Google, demanda ou outras mudanças paralelas no site.";

function buildCaseGscFilters(input: {
  query: string;
  countryCodeAlpha3: string | null;
  device: CannibalizationDevice;
}): GscPerformanceFilter[] {
  const filters: GscPerformanceFilter[] = [];
  if (input.countryCodeAlpha3) {
    filters.push({
      dimension: "country",
      operator: "equals",
      expression: input.countryCodeAlpha3,
    });
  }
  if (input.device !== "all") {
    filters.push({
      dimension: "device",
      operator: "equals",
      expression: input.device.toUpperCase(),
    });
  }
  filters.push({
    dimension: "query",
    operator: "equals",
    expression: input.query,
  });
  return filters;
}

type GscFetchState = {
  connected: boolean;
  reason: CannibalizationGscStatus["reason"];
  siteUrl: string | null;
  range: CannibalizationGscStatus["range"];
};

async function fetchGscWindowRows(input: {
  projectId: string;
  startDate: string;
  endDate: string;
  filters: GscPerformanceFilter[];
  state: GscFetchState;
}): Promise<GscSearchAnalyticsRow[]> {
  if (!input.state.connected) return [];
  try {
    const result = await GscService.getPerformance({
      projectId: input.projectId,
      startDate: input.startDate,
      endDate: input.endDate,
      type: "web",
      dimensions: ["query", "page", "device"],
      filters: input.filters,
      rowLimit: GSC_MAX_APP_ROW_LIMIT,
    });
    input.state.siteUrl = result.siteUrl;
    input.state.range = {
      startDate: result.request.startDate,
      endDate: result.request.endDate,
    };
    return result.rows;
  } catch (error) {
    if (error instanceof GscNotConnectedError) {
      input.state.connected = false;
      input.state.reason = "not_connected";
      input.state.siteUrl = null;
      input.state.range = null;
      return [];
    }
    if (isExpectedGrantFailure(error)) {
      input.state.connected = false;
      input.state.reason = "grant_error";
      input.state.siteUrl = null;
      input.state.range = null;
      return [];
    }
    throw error;
  }
}

async function getCaseImpact(input: {
  projectId: string;
  caseId: string;
  reviewId?: string;
  now?: Date;
}): Promise<CannibalizationCaseImpactReport> {
  const caseRow = await CannibalizationHistoryRepository.getCaseByIdForProject(
    input.projectId,
    input.caseId,
  );
  if (!caseRow) {
    throw new AppError(
      "NOT_FOUND",
      "Caso de canibalização não encontrado para este projeto.",
    );
  }

  const reviews = await CannibalizationHistoryRepository.getReviewsByCaseId(
    input.projectId,
    caseRow.id,
  );

  const availableInterventions: CannibalizationImpactInterventionOption[] =
    reviews.filter(isInterventionReview).map((r) => ({
      reviewId: r.id,
      reviewedAt: r.reviewedAt,
      responsible: r.responsible,
      humanDecision: r.humanDecision,
      interventionType: r.interventionType,
      primaryUrl: r.primaryUrl,
      suggestedAction: r.suggestedAction,
    }));

  const selectedIntervention = selectImpactIntervention(
    availableInterventions,
    input.reviewId,
  );
  if (input.reviewId && !selectedIntervention) {
    throw new AppError(
      "NOT_FOUND",
      "Intervenção informada não encontrada para este caso.",
    );
  }

  if (!selectedIntervention) {
    return {
      projectId: input.projectId,
      caseId: caseRow.id,
      query: caseRow.query,
      primaryUrl: caseRow.primaryUrl,
      gscStatus: {
        connected: false,
        reason: "not_connected",
        siteUrl: null,
        range: null,
      },
      hasIntervention: false,
      selectedIntervention: null,
      availableInterventions: [],
      windows: [],
      disclaimer: IMPACT_DISCLAIMER,
      limitations: [
        "Registre uma decisão humana ou intervenção técnica na aba de revisão para habilitar a comparação antes e depois aos 28 e 56 dias.",
      ],
    };
  }

  const now = input.now ?? new Date();
  const interventionDate = selectedIntervention.reviewedAt.slice(0, 10);
  const boundsList = IMPACT_HORIZONS.map((horizon) =>
    buildImpactWindowBounds(interventionDate, horizon, now),
  );

  const widestBounds = boundsList[1] ?? boundsList[0];
  if (!widestBounds) {
    throw new AppError(
      "INTERNAL_ERROR",
      "Horizontes de comparação não configurados.",
    );
  }
  const earliestStart = widestBounds.beforeStart;
  const latestEnd = widestBounds.afterEnd;

  const allRankSnapshots = caseRow.configId
    ? await CannibalizationRepository.getCompletedSnapshotsForCaseBetween({
        projectId: input.projectId,
        configId: caseRow.configId,
        sinceTimestamp: toRankTrackingTimestamp(
          new Date(`${addUtcDays(earliestStart, -1)}T00:00:00Z`),
        ),
        untilTimestamp: toRankTrackingTimestamp(
          new Date(`${addUtcDays(latestEnd, 1)}T23:59:59Z`),
        ),
      })
    : [];

  const gscFilters = buildCaseGscFilters({
    query: caseRow.query,
    countryCodeAlpha3: caseRow.countryCodeAlpha3,
    device: caseRow.device,
  });

  const gscState: GscFetchState = {
    connected: true,
    reason: "connected",
    siteUrl: null,
    range: null,
  };

  const gscByHorizon = new Map<
    28 | 56,
    {
      beforeRows: GscSearchAnalyticsRow[];
      afterRows: GscSearchAnalyticsRow[];
    }
  >();

  for (const bounds of boundsList) {
    if (!gscState.connected) {
      gscByHorizon.set(bounds.horizonDays, { beforeRows: [], afterRows: [] });
      continue;
    }

    if (bounds.gscWindowComplete && bounds.gscBaselineInRetention) {
      const [beforeRows, afterRows] = await Promise.all([
        fetchGscWindowRows({
          projectId: input.projectId,
          startDate: bounds.beforeStart,
          endDate: bounds.beforeEnd,
          filters: gscFilters,
          state: gscState,
        }),
        fetchGscWindowRows({
          projectId: input.projectId,
          startDate: bounds.afterStart,
          endDate: bounds.afterEnd,
          filters: gscFilters,
          state: gscState,
        }),
      ]);
      gscByHorizon.set(bounds.horizonDays, { beforeRows, afterRows });
    } else if (bounds.rankWindowComplete && bounds.gscBaselineInRetention) {
      const beforeRows = await fetchGscWindowRows({
        projectId: input.projectId,
        startDate: bounds.beforeStart,
        endDate: bounds.beforeEnd,
        filters: gscFilters,
        state: gscState,
      });
      gscByHorizon.set(bounds.horizonDays, { beforeRows, afterRows: [] });
    } else {
      gscByHorizon.set(bounds.horizonDays, { beforeRows: [], afterRows: [] });
    }
  }

  const effectivePrimaryUrl =
    selectedIntervention.primaryUrl ?? caseRow.primaryUrl;
  const market = toMarketFromCaseRow(caseRow);
  const windows = boundsList.map((bounds) => {
    const gscPair = gscByHorizon.get(bounds.horizonDays) ?? {
      beforeRows: [],
      afterRows: [],
    };
    return buildImpactWindowComparison({
      caseId: caseRow.id,
      query: caseRow.query,
      market,
      device: caseRow.device,
      primaryUrl: effectivePrimaryUrl,
      bounds,
      gscConnected: gscState.connected,
      beforeGscUrls: extractGscUrlsForCase(
        gscPair.beforeRows,
        caseRow.normalizedQuery,
        caseRow.device,
      ),
      afterGscUrls: extractGscUrlsForCase(
        gscPair.afterRows,
        caseRow.normalizedQuery,
        caseRow.device,
      ),
      allRankSnapshots,
    });
  });

  const limitations: string[] = [];
  if (!gscState.connected) {
    limitations.push(
      "Google Search Console não conectado ou sem autorização: cliques, impressões e posição do GSC permanecem indisponíveis; a comparação usa apenas o rank-tracking (modo hipótese).",
    );
  } else {
    limitations.push(
      `Janelas pós-intervenção no GSC consideram o atraso padrão de ${IMPACT_GSC_DATA_LAG_DAYS} dias para consolidação dos dados.`,
    );
  }
  if (!caseRow.configId) {
    limitations.push(
      "Este caso não possui configuração vinculada no rank-tracking; alternância de URLs e posições SERP do tracker não estão disponíveis.",
    );
  }
  if (caseRow.locationName !== null) {
    limitations.push(
      "O rank-tracking está configurado por cidade, enquanto o GSC é consultado no nível de país.",
    );
  }

  return {
    projectId: input.projectId,
    caseId: caseRow.id,
    query: caseRow.query,
    primaryUrl: effectivePrimaryUrl,
    gscStatus: {
      connected: gscState.connected,
      reason: gscState.reason,
      siteUrl: gscState.siteUrl,
      range: gscState.range,
    },
    hasIntervention: true,
    selectedIntervention,
    availableInterventions,
    windows,
    disclaimer: IMPACT_DISCLAIMER,
    limitations,
  };
}

export const CannibalizationImpactService = {
  getCaseImpact,
};
