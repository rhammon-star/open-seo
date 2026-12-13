import type { CannibalizationRankSnapshotRow } from "@/server/features/cannibalization/repositories/CannibalizationRepository";
import type { GscAggregatedUrl } from "@/server/features/cannibalization/services/aggregation";
import { diagnoseQuerySlice } from "@/server/features/cannibalization/services/diagnoseSlice";
import { MIN_IMPRESSIONS_FOR_STRONG_SIGNAL } from "@/server/features/cannibalization/services/diagnosisExplanation";
import {
  IMPACT_GSC_DATA_LAG_DAYS,
  filterRankSnapshotsForWindow,
  type ImpactWindowBounds,
} from "@/server/features/cannibalization/services/CannibalizationImpactWindows";
import {
  normalizeQueryText,
  type CannibalizationImpactDeltas,
  type CannibalizationImpactOutcome,
  type CannibalizationImpactPeriodMetrics,
  type CannibalizationImpactWindowComparison,
} from "@/shared/cannibalization";
import type {
  CannibalizationDevice,
  CannibalizationMarket,
} from "@/types/schemas/cannibalization";

function evaluateWindowSide(input: {
  id: string;
  windowStart: string;
  windowEnd: string;
  query: string;
  market: CannibalizationMarket;
  device: CannibalizationDevice;
  horizonDays: 28 | 56;
  gscConnected: boolean;
  gscUrls: GscAggregatedUrl[];
  rankSnapshots: CannibalizationRankSnapshotRow[];
}): CannibalizationImpactPeriodMetrics {
  const hasGscData = input.gscConnected && input.gscUrls.length > 0;
  const hasRankData = input.rankSnapshots.length > 0;

  if (!hasGscData && !hasRankData) {
    return {
      windowStart: input.windowStart,
      windowEnd: input.windowEnd,
      hasGscData: false,
      hasRankData: false,
      gscClicks: null,
      gscImpressions: null,
      gscPosition: null,
      gscWinningUrl: null,
      secondaryUrlShare: null,
      urlCount: 0,
      rankSnapshotsCount: 0,
      rankSwitchCount: 0,
      rankLatestPosition: null,
      rankWinningUrl: null,
      winningUrl: null,
      classification: null,
    };
  }

  const diag = diagnoseQuerySlice({
    id: input.id,
    query: input.query,
    market: input.market,
    device: input.device,
    lookbackDays: input.horizonDays,
    gscConnected: input.gscConnected,
    gscUrls: input.gscUrls,
    rankSnapshots: input.rankSnapshots,
  });

  const gscImpressions = diag.metrics.gscTotalImpressions;
  const gscClicks = diag.metrics.gscTotalClicks;
  let gscPosition: number | null = null;
  if (hasGscData && gscImpressions !== null && gscImpressions > 0) {
    const weightedSum = diag.urls.reduce(
      (sum, u) => sum + (u.gsc ? u.gsc.position * u.gsc.impressions : 0),
      0,
    );
    gscPosition = weightedSum / gscImpressions;
  }

  const topGsc = hasGscData
    ? (diag.urls.find((u) => (u.gsc?.impressions ?? 0) > 0) ?? null)
    : null;
  const gscWinningUrl = topGsc?.url ?? null;
  const rankWinningUrl = diag.metrics.rankTrackingLatestUrl;

  return {
    windowStart: input.windowStart,
    windowEnd: input.windowEnd,
    hasGscData,
    hasRankData,
    gscClicks,
    gscImpressions,
    gscPosition,
    gscWinningUrl,
    secondaryUrlShare: diag.metrics.secondaryUrlShare,
    urlCount: diag.metrics.urlCount,
    rankSnapshotsCount: diag.metrics.rankTrackingSnapshotCount,
    rankSwitchCount: diag.metrics.rankTrackingSwitchCount,
    rankLatestPosition: diag.metrics.rankTrackingLatestPosition,
    rankWinningUrl,
    winningUrl: gscWinningUrl ?? rankWinningUrl ?? null,
    classification: diag.classification,
  };
}

function computeDeltas(
  before: CannibalizationImpactPeriodMetrics,
  after: CannibalizationImpactPeriodMetrics,
  primaryUrl: string | null,
): CannibalizationImpactDeltas {
  const clicks =
    before.gscClicks !== null && after.gscClicks !== null
      ? after.gscClicks - before.gscClicks
      : null;
  const clicksPct =
    clicks !== null && before.gscClicks !== null && before.gscClicks > 0
      ? clicks / before.gscClicks
      : null;
  const impressions =
    before.gscImpressions !== null && after.gscImpressions !== null
      ? after.gscImpressions - before.gscImpressions
      : null;
  const impressionsPct =
    impressions !== null &&
    before.gscImpressions !== null &&
    before.gscImpressions > 0
      ? impressions / before.gscImpressions
      : null;
  const gscPosition =
    before.gscPosition !== null && after.gscPosition !== null
      ? after.gscPosition - before.gscPosition
      : null;
  const rankPosition =
    before.rankLatestPosition !== null && after.rankLatestPosition !== null
      ? after.rankLatestPosition - before.rankLatestPosition
      : null;
  const secondaryUrlShare =
    before.secondaryUrlShare !== null && after.secondaryUrlShare !== null
      ? after.secondaryUrlShare - before.secondaryUrlShare
      : null;
  const winningUrlChanged =
    before.winningUrl !== null && after.winningUrl !== null
      ? before.winningUrl !== after.winningUrl
      : null;
  const matchesPrimaryUrl =
    primaryUrl !== null && after.winningUrl !== null
      ? after.winningUrl === primaryUrl
      : null;

  return {
    clicks,
    clicksPct,
    impressions,
    impressionsPct,
    gscPosition,
    rankPosition,
    secondaryUrlShare,
    winningUrlChanged,
    matchesPrimaryUrl,
  };
}

function classifyOutcome(input: {
  bounds: ImpactWindowBounds;
  gscConnected: boolean;
  before: CannibalizationImpactPeriodMetrics;
  after: CannibalizationImpactPeriodMetrics;
  primaryUrl: string | null;
}): { outcome: CannibalizationImpactOutcome; outcomeReason: string } {
  const { bounds, gscConnected, before, after, primaryUrl } = input;
  const { horizonDays } = bounds;

  if (gscConnected && !bounds.gscWindowComplete) {
    return {
      outcome: "insufficient_data",
      outcomeReason: `Janela de ${horizonDays} dias pós-intervenção ainda em andamento no GSC (encerra em ${bounds.afterEnd}; disponível após ${bounds.gscAvailableAt} considerando o atraso de ${IMPACT_GSC_DATA_LAG_DAYS} dias).`,
    };
  }

  if (gscConnected && !bounds.gscBaselineInRetention) {
    return {
      outcome: "insufficient_data",
      outcomeReason: `A janela pré-intervenção (${bounds.beforeStart} a ${bounds.beforeEnd}) ultrapassa a retenção de 16 meses do GSC, impedindo comparação equivalente.`,
    };
  }

  if (!gscConnected && !bounds.rankWindowComplete) {
    return {
      outcome: "insufficient_data",
      outcomeReason: `Janela de ${horizonDays} dias pós-intervenção ainda em andamento (encerra em ${bounds.afterEnd}).`,
    };
  }

  const beforeHasSignal =
    (before.hasGscData && (before.gscImpressions ?? 0) > 0) ||
    before.rankSnapshotsCount > 0;
  if (!beforeHasSignal) {
    return {
      outcome: "insufficient_data",
      outcomeReason: `Sem dados suficientes no GSC nem no rank-tracking na janela pré-intervenção (${bounds.beforeStart} a ${bounds.beforeEnd}) para formar linha de base equivalente.`,
    };
  }

  const isPersistent =
    after.classification === "probable_conflict" ||
    after.classification === "duplication" ||
    (after.urlCount >= 2 && after.rankSwitchCount >= 1);

  if (isPersistent) {
    const conflictKind =
      after.classification === "duplication"
        ? "duplicação técnica"
        : "competição entre múltiplas URLs";
    return {
      outcome: "persistent",
      outcomeReason: `Na janela de ${horizonDays} dias pós-intervenção (${bounds.afterStart} a ${bounds.afterEnd}), os sinais de ${conflictKind} permanecem presentes (observação temporal; não implica causalidade).`,
    };
  }

  if (gscConnected) {
    if (!after.hasGscData && after.rankSnapshotsCount < 2) {
      return {
        outcome: "insufficient_data",
        outcomeReason: `Sem impressões observadas no GSC nem coletas suficientes no rank-tracking entre ${bounds.afterStart} e ${bounds.afterEnd}.`,
      };
    }
    if (
      after.hasGscData &&
      (after.gscImpressions ?? 0) < MIN_IMPRESSIONS_FOR_STRONG_SIGNAL &&
      after.rankSnapshotsCount < 2
    ) {
      return {
        outcome: "insufficient_data",
        outcomeReason: `Volume pós-intervenção baixo no GSC (< ${MIN_IMPRESSIONS_FOR_STRONG_SIGNAL} impressões) e poucas coletas no rank-tracking para concluir estabilização com segurança.`,
      };
    }
  } else if (after.rankSnapshotsCount < 2) {
    return {
      outcome: "insufficient_data",
      outcomeReason: `Sem GSC conectado e com menos de 2 coletas no rank-tracking entre ${bounds.afterStart} e ${bounds.afterEnd}, não é possível verificar se houve alternância.`,
    };
  }

  const mismatchNote =
    primaryUrl !== null &&
    after.winningUrl !== null &&
    after.winningUrl !== primaryUrl
      ? ` Atenção: a URL vencedora observada (${after.winningUrl}) difere da URL principal definida (${primaryUrl}).`
      : "";

  const resolvedReason =
    after.classification === "legitimate_variant"
      ? `Na janela de ${horizonDays} dias pós-intervenção (${bounds.afterStart} a ${bounds.afterEnd}), restaram apenas variações legítimas sem sinal suficiente de conflito ou alternância.${mismatchNote}`
      : `Na janela de ${horizonDays} dias pós-intervenção (${bounds.afterStart} a ${bounds.afterEnd}), não foi mais observado conflito ativo entre URLs concorrentes.${mismatchNote}`;

  return { outcome: "resolved", outcomeReason: resolvedReason };
}

export function buildImpactWindowComparison(input: {
  caseId: string;
  query: string;
  market: CannibalizationMarket;
  device: CannibalizationDevice;
  primaryUrl: string | null;
  bounds: ImpactWindowBounds;
  gscConnected: boolean;
  beforeGscUrls: GscAggregatedUrl[];
  afterGscUrls: GscAggregatedUrl[];
  allRankSnapshots: CannibalizationRankSnapshotRow[];
}): CannibalizationImpactWindowComparison {
  const normalizedQuery = normalizeQueryText(input.query);
  const beforeRank = filterRankSnapshotsForWindow(
    input.allRankSnapshots,
    normalizedQuery,
    input.device,
    input.bounds.beforeStart,
    input.bounds.beforeEnd,
  );
  const afterRank = filterRankSnapshotsForWindow(
    input.allRankSnapshots,
    normalizedQuery,
    input.device,
    input.bounds.afterStart,
    input.bounds.afterEnd,
  );

  const before = evaluateWindowSide({
    id: `${input.caseId}:impact:${input.bounds.horizonDays}d:before`,
    windowStart: input.bounds.beforeStart,
    windowEnd: input.bounds.beforeEnd,
    query: input.query,
    market: input.market,
    device: input.device,
    horizonDays: input.bounds.horizonDays,
    gscConnected: input.gscConnected,
    gscUrls: input.beforeGscUrls,
    rankSnapshots: beforeRank,
  });

  const after = evaluateWindowSide({
    id: `${input.caseId}:impact:${input.bounds.horizonDays}d:after`,
    windowStart: input.bounds.afterStart,
    windowEnd: input.bounds.afterEnd,
    query: input.query,
    market: input.market,
    device: input.device,
    horizonDays: input.bounds.horizonDays,
    gscConnected: input.gscConnected,
    gscUrls: input.afterGscUrls,
    rankSnapshots: afterRank,
  });

  const deltas = computeDeltas(before, after, input.primaryUrl);
  const { outcome, outcomeReason } = classifyOutcome({
    bounds: input.bounds,
    gscConnected: input.gscConnected,
    before,
    after,
    primaryUrl: input.primaryUrl,
  });

  return {
    horizonDays: input.bounds.horizonDays,
    outcome,
    outcomeReason,
    before,
    after,
    deltas,
  };
}
