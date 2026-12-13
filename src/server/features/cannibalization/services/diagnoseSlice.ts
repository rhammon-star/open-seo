import { sort } from "remeda";
import type { CannibalizationRankSnapshotRow } from "@/server/features/cannibalization/repositories/CannibalizationRepository";
import {
  accumulateUrls,
  type GscAggregatedUrl,
} from "@/server/features/cannibalization/services/aggregation";
import {
  buildEvidences,
  buildRecommendation,
  classifyQuerySignals,
  computeConfidence,
} from "@/server/features/cannibalization/services/diagnosisExplanation";
import {
  describeDuplicationSignals,
  inspectUrlIntentAndVariants,
  normalizeCloneSlugKey,
  normalizeUrlForDuplicationKey,
} from "@/server/features/cannibalization/services/urlIntent";
import { deriveCannibalizationSeverity } from "@/shared/cannibalization";
import type {
  CannibalizationDataSource,
  CannibalizationDevice,
  CannibalizationMarket,
  CannibalizationQueryDiagnostic,
  CannibalizationUrlDetail,
} from "@/types/schemas/cannibalization";

export function diagnoseQuerySlice(input: {
  id: string;
  query: string;
  market: CannibalizationMarket;
  device: CannibalizationDevice;
  lookbackDays?: number;
  gscConnected: boolean;
  gscUrls: GscAggregatedUrl[];
  rankSnapshots: CannibalizationRankSnapshotRow[];
}): CannibalizationQueryDiagnostic {
  const {
    id,
    query,
    market,
    device,
    lookbackDays,
    gscConnected,
    gscUrls,
    rankSnapshots,
  } = input;
  const acc = accumulateUrls(gscUrls, rankSnapshots);
  const hasGscData = gscConnected && gscUrls.length > 0;
  const hasRankData = acc.orderedSnapshots.length > 0;
  const dataSource: CannibalizationDataSource =
    hasGscData && hasRankData
      ? "gsc_and_rank_tracking"
      : hasRankData
        ? "rank_tracking_only"
        : "gsc_only";
  const isHypothesis = !gscConnected || !hasGscData;

  const urlEntries = sort(
    Array.from(acc.urlMap.values()),
    (a, b) =>
      b.gscImpressions - a.gscImpressions ||
      b.rankAppearances - a.rankAppearances ||
      a.url.localeCompare(b.url),
  );

  const urlDetails: CannibalizationUrlDetail[] = urlEntries.map((entry) => {
    const inspection = inspectUrlIntentAndVariants(entry.url, query);
    return {
      url: entry.url,
      normalizedUrl: inspection.normalizedUrl,
      pageRole: inspection.pageRole,
      variantAttributes: inspection.variantAttributes,
      gsc:
        hasGscData && entry.hasGsc
          ? {
              clicks: entry.gscClicks,
              impressions: entry.gscImpressions,
              ctr:
                entry.gscImpressions > 0
                  ? entry.gscClicks / entry.gscImpressions
                  : 0,
              position:
                entry.gscImpressions > 0
                  ? entry.gscPositionWeightedSum / entry.gscImpressions
                  : 0,
              impressionShare:
                acc.gscTotalImpressionsValue > 0
                  ? entry.gscImpressions / acc.gscTotalImpressionsValue
                  : 0,
            }
          : null,
      rankTracking:
        entry.rankAppearances > 0
          ? {
              currentPosition: entry.rankLatestPosition,
              bestPosition: entry.rankBestPosition,
              appearances: entry.rankAppearances,
              latestSeenAt: entry.rankLatestSeenAt,
              isLatestWinner: entry.isLatestRankWinner,
            }
          : null,
    };
  });

  const shares =
    hasGscData && acc.gscTotalImpressionsValue > 0
      ? urlDetails.map((u) => u.gsc?.impressionShare ?? 0).filter((s) => s > 0)
      : [];
  const primaryUrlShare = shares.length > 0 ? Math.max(...shares) : null;
  const secondaryUrlShare =
    primaryUrlShare !== null ? Math.max(0, 1 - primaryUrlShare) : null;
  const impressionSplitIndex =
    shares.length > 0
      ? Math.max(0, 1 - shares.reduce((sum, s) => sum + s * s, 0))
      : null;

  const distinctRankUrls = new Set(acc.snapshotsWithUrl.map((s) => s.url)).size;
  const switchRate =
    acc.snapshotsWithUrl.length > 1
      ? acc.switchCount / (acc.snapshotsWithUrl.length - 1)
      : 0;
  const topGscUrl = hasGscData
    ? (urlDetails.find((u) => (u.gsc?.impressions ?? 0) > 0) ?? null)
    : null;
  const gscVsRankLeaderDivergence = Boolean(
    topGscUrl &&
    acc.latestRankUrl &&
    topGscUrl.url !== acc.latestRankUrl &&
    normalizeUrlForDuplicationKey(topGscUrl.url) !==
      normalizeUrlForDuplicationKey(acc.latestRankUrl),
  );

  const canonicalGroups = new Map<string, CannibalizationUrlDetail[]>();
  const cloneGroups = new Map<string, CannibalizationUrlDetail[]>();
  for (const detail of urlDetails) {
    const canon = canonicalGroups.get(detail.normalizedUrl) ?? [];
    canon.push(detail);
    canonicalGroups.set(detail.normalizedUrl, canon);

    const cloneKey = normalizeCloneSlugKey(detail.url);
    const clone = cloneGroups.get(cloneKey) ?? [];
    clone.push(detail);
    cloneGroups.set(cloneKey, clone);
  }

  const duplicationReasons = describeDuplicationSignals(
    urlDetails.map((u) => u.url),
  );
  const relevantDuplicateGroup = [
    ...Array.from(canonicalGroups.values()).filter((g) => g.length > 1),
    ...Array.from(cloneGroups.values()).filter((g) => g.length > 1),
  ].find((group) => {
    const groupShare = group.reduce(
      (sum, item) => sum + (item.gsc?.impressionShare ?? 0),
      0,
    );
    const hasRank = group.some((item) => item.rankTracking !== null);
    return hasGscData ? groupShare >= 0.25 || hasRank : hasRank;
  });

  const canonicalReps = Array.from(canonicalGroups.values())
    .map((group) => group[0])
    .filter((item): item is CannibalizationUrlDetail => item !== undefined);
  const variantReps = canonicalReps.filter((u) => u.pageRole === "variant");
  const commercialOrCoreReps = canonicalReps.filter(
    (u) =>
      u.pageRole === "category" ||
      u.pageRole === "product" ||
      u.pageRole === "other" ||
      u.pageRole === "homepage",
  );
  const informationalReps = canonicalReps.filter(
    (u) => u.pageRole === "informational",
  );
  const hasCompetingSubstitutes =
    commercialOrCoreReps.length >= 2 ||
    (commercialOrCoreReps.length >= 1 &&
      informationalReps.length >= 1 &&
      ((secondaryUrlShare ?? 0) >= 0.25 ||
        acc.switchCount >= 1 ||
        gscVsRankLeaderDivergence));
  const secondaryNonVariantShare = hasGscData
    ? canonicalReps
        .slice(1)
        .filter((u) => u.pageRole !== "variant")
        .reduce((sum, u) => sum + (u.gsc?.impressionShare ?? 0), 0)
    : 0;

  const classification = classifyQuerySignals({
    distinctRawUrls: urlDetails.length,
    hasGscData,
    gscTotalImpressionsValue: acc.gscTotalImpressionsValue,
    primaryUrlShare,
    secondaryUrlShare,
    secondaryNonVariantShare,
    snapshotsWithUrlCount: acc.snapshotsWithUrl.length,
    switchCount: acc.switchCount,
    switchRate,
    gscVsRankLeaderDivergence,
    hasRelevantDuplication: Boolean(relevantDuplicateGroup),
    canonicalKeyCount: canonicalGroups.size,
    canonicalRepCount: canonicalReps.length,
    hasCompetingSubstitutes,
    variantRepsCount: variantReps.length,
    commercialOrCoreRepsCount: commercialOrCoreReps.length,
    informationalRepsCount: informationalReps.length,
  });

  const confidence = computeConfidence({
    classification,
    isHypothesis,
    gscTotalImpressionsValue: acc.gscTotalImpressionsValue,
    snapshotsCount: acc.snapshotsWithUrl.length,
    switchCount: acc.switchCount,
    secondaryUrlShare,
    hasCompetingSubstitutes,
    hasRelevantDuplication: Boolean(relevantDuplicateGroup),
    gscVsRankLeaderDivergence,
  });

  const severity = deriveCannibalizationSeverity({
    classification,
    isHypothesis,
    confidenceLevel: confidence.level,
    secondaryUrlShare,
    switchCount: acc.switchCount,
  });

  return {
    id,
    query,
    market,
    device,
    classification,
    severity,
    confidence,
    isHypothesis,
    dataSource,
    metrics: {
      gscTotalClicks: hasGscData ? acc.gscTotalClicksValue : null,
      gscTotalImpressions: hasGscData ? acc.gscTotalImpressionsValue : null,
      urlCount: urlDetails.length,
      primaryUrlShare,
      secondaryUrlShare,
      impressionSplitIndex,
      rankTrackingLatestUrl: acc.latestRankUrl,
      rankTrackingLatestPosition: acc.latestSnapshot?.position ?? null,
      rankTrackingPreviousPosition: acc.previousSnapshot?.position ?? null,
      rankTrackingSnapshotCount: acc.orderedSnapshots.length,
      rankTrackingDistinctUrls: distinctRankUrls,
      rankTrackingSwitchCount: acc.switchCount,
      rankTrackingSwitchRate: switchRate,
      gscVsRankLeaderDivergence,
    },
    urls: urlDetails,
    evidences: buildEvidences({
      classification,
      lookbackDays,
      gscConnected,
      hasGscData,
      hasRankData,
      gscTotalClicksValue: acc.gscTotalClicksValue,
      gscTotalImpressionsValue: acc.gscTotalImpressionsValue,
      primaryUrlShare,
      secondaryUrlShare,
      urlDetails,
      snapshotsWithUrlCount: acc.snapshotsWithUrl.length,
      distinctRankUrls,
      switchCount: acc.switchCount,
      switchRate,
      gscVsRankLeaderDivergence,
      topGscUrl,
      latestRankUrl: acc.latestRankUrl,
      duplicationReasons,
      variantReps,
      commercialOrCoreReps,
      informationalReps,
    }),
    recommendation: buildRecommendation({
      classification,
      isHypothesis,
      gscConnected,
      query,
      urlDetails,
      duplicationReasons,
    }),
  };
}
