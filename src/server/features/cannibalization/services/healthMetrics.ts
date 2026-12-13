import type {
  CannibalizationConfigRow,
  CannibalizationTrackedKeywordRow,
} from "@/server/features/cannibalization/repositories/CannibalizationRepository";
import type { GscIndexedEntry } from "@/server/features/cannibalization/services/aggregation";
import {
  CANNIBALIZATION_HEALTH_FORMULA,
  formatHealthScore,
  normalizeQueryText,
} from "@/shared/cannibalization";
import type {
  CannibalizationCoverage,
  CannibalizationDeviceFilter,
  CannibalizationHealth,
  CannibalizationQueryDiagnostic,
} from "@/types/schemas/cannibalization";

export function getDevicesForConfig(
  configDevices: "both" | "desktop" | "mobile",
  requestedDevice: CannibalizationDeviceFilter,
): Array<"desktop" | "mobile"> {
  const available: Array<"desktop" | "mobile"> =
    configDevices === "both" ? ["desktop", "mobile"] : [configDevices];
  return requestedDevice === "all"
    ? available
    : available.filter((d) => d === requestedDevice);
}

function hasDiagnosticSample(item: CannibalizationQueryDiagnostic): boolean {
  return (
    item.metrics.urlCount > 0 &&
    ((item.metrics.gscTotalImpressions ?? 0) > 0 ||
      (item.metrics.gscTotalClicks ?? 0) > 0 ||
      item.metrics.rankTrackingSnapshotCount > 0)
  );
}

export function computeHealthAndCoverage(input: {
  diagnostics: CannibalizationQueryDiagnostic[];
  indexedGscByCountry: Map<string, Map<string, GscIndexedEntry>>;
  trackedKeywords: CannibalizationTrackedKeywordRow[];
  configs: CannibalizationConfigRow[];
  requestedDevice: CannibalizationDeviceFilter;
}): {
  health: CannibalizationHealth;
  coverage: CannibalizationCoverage;
} {
  const byQuery = new Map<string, CannibalizationQueryDiagnostic[]>();
  const allObservedUrls = new Set<string>();
  const affectedQueries = new Set<string>();
  const affectedUrls = new Set<string>();
  const probableConflictUrls = new Set<string>();

  for (const item of input.diagnostics) {
    const qKey = normalizeQueryText(item.query);
    const list = byQuery.get(qKey) ?? [];
    list.push(item);
    byQuery.set(qKey, list);

    for (const urlItem of item.urls) {
      allObservedUrls.add(urlItem.url);
    }

    if (item.classification === "probable_conflict") {
      affectedQueries.add(qKey);
      for (const urlItem of item.urls) {
        probableConflictUrls.add(urlItem.url);
        affectedUrls.add(urlItem.url);
      }
    } else if (item.classification === "duplication") {
      affectedQueries.add(qKey);
      for (const urlItem of item.urls) {
        affectedUrls.add(urlItem.url);
      }
    }
  }

  let evaluableQueriesCount = 0;
  let probableConflictQueriesCount = 0;
  let duplicationQueriesCount = 0;
  let legitimateVariantQueriesCount = 0;
  let inconclusiveQueriesCount = 0;
  let bothSourcesQueriesCount = 0;
  let gscOnlyQueriesCount = 0;
  let rankOnlyQueriesCount = 0;

  for (const slices of byQuery.values()) {
    const evaluableSlices = slices.filter(hasDiagnosticSample);
    if (evaluableSlices.length === 0) continue;

    evaluableQueriesCount += 1;

    if (evaluableSlices.some((d) => d.dataSource === "gsc_and_rank_tracking")) {
      bothSourcesQueriesCount += 1;
    } else if (evaluableSlices.some((d) => d.dataSource === "gsc_only")) {
      gscOnlyQueriesCount += 1;
    } else {
      rankOnlyQueriesCount += 1;
    }

    if (evaluableSlices.some((d) => d.classification === "probable_conflict")) {
      probableConflictQueriesCount += 1;
    } else if (
      evaluableSlices.some((d) => d.classification === "duplication")
    ) {
      duplicationQueriesCount += 1;
    } else if (
      evaluableSlices.some((d) => d.classification === "legitimate_variant")
    ) {
      legitimateVariantQueriesCount += 1;
    } else {
      inconclusiveQueriesCount += 1;
    }
  }

  const gscQueries = new Set<string>();
  const gscMultiUrlQueries = new Set<string>();
  for (const gscIndex of input.indexedGscByCountry.values()) {
    for (const entry of gscIndex.values()) {
      if (
        input.requestedDevice !== "all" &&
        entry.device !== input.requestedDevice
      ) {
        continue;
      }
      gscQueries.add(entry.normalizedQuery);
      if (entry.urls.length >= 2) {
        gscMultiUrlQueries.add(entry.normalizedQuery);
      }
    }
  }

  const activeConfigIds = new Set(
    input.configs
      .filter(
        (c) => getDevicesForConfig(c.devices, input.requestedDevice).length > 0,
      )
      .map((c) => c.id),
  );
  const trackedQuerySet = new Set<string>();
  for (const kw of input.trackedKeywords) {
    if (activeConfigIds.has(kw.configId)) {
      trackedQuerySet.add(normalizeQueryText(kw.keyword));
    }
  }

  const available = evaluableQueriesCount > 0;
  const rawScore = available
    ? 100 * (1 - probableConflictQueriesCount / evaluableQueriesCount)
    : null;
  const score =
    rawScore !== null
      ? Math.round(Math.max(0, Math.min(100, rawScore)) * 10) / 10
      : null;
  const status =
    score === null
      ? "unavailable"
      : score >= 85
        ? "healthy"
        : score >= 60
          ? "warning"
          : "critical";
  const substitutedFormula =
    score !== null
      ? `100 × (1 − ${probableConflictQueriesCount} / ${evaluableQueriesCount}) = ${formatHealthScore(score)}`
      : null;

  const totalAnalyzedQueriesCount = byQuery.size;
  const coverageRatio =
    totalAnalyzedQueriesCount > 0
      ? evaluableQueriesCount / totalAnalyzedQueriesCount
      : null;

  return {
    health: {
      available,
      status,
      score,
      formula: CANNIBALIZATION_HEALTH_FORMULA,
      substitutedFormula,
      evaluableQueriesCount,
      probableConflictQueriesCount,
      duplicationQueriesCount,
      legitimateVariantQueriesCount,
      inconclusiveQueriesCount,
      affectedQueriesCount: affectedQueries.size,
      affectedUrlsCount: affectedUrls.size,
      probableConflictUrlsCount: probableConflictUrls.size,
    },
    coverage: {
      totalAnalyzedQueriesCount,
      totalObservedUrlsCount: allObservedUrls.size,
      evaluableQueriesCount,
      gscQueriesCount: gscQueries.size,
      gscMultiUrlQueriesCount: gscMultiUrlQueries.size,
      trackedKeywordsCount: trackedQuerySet.size,
      bothSourcesQueriesCount,
      gscOnlyQueriesCount,
      rankOnlyQueriesCount,
      coverageRatio,
    },
  };
}
