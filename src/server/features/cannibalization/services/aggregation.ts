import { sort } from "remeda";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import type { CannibalizationRankSnapshotRow } from "@/server/features/cannibalization/repositories/CannibalizationRepository";
import { normalizeQueryText } from "@/shared/cannibalization";

export type UrlAccumulator = {
  url: string;
  gscClicks: number;
  gscImpressions: number;
  gscPositionWeightedSum: number;
  hasGsc: boolean;
  rankAppearances: number;
  rankBestPosition: number | null;
  rankLatestPosition: number | null;
  rankLatestSeenAt: string | null;
  isLatestRankWinner: boolean;
};

export type GscAggregatedUrl = {
  url: string;
  clicks: number;
  impressions: number;
  position: number;
  ctr: number;
};

export type GscIndexedEntry = {
  displayQuery: string;
  device: "desktop" | "mobile";
  normalizedQuery: string;
  urls: GscAggregatedUrl[];
};

function normalizeGscDevice(
  rawDevice: string | undefined,
): "desktop" | "mobile" | "other" {
  const upper = rawDevice?.toUpperCase();
  if (upper === "DESKTOP") return "desktop";
  if (upper === "MOBILE") return "mobile";
  return "other";
}

export function indexGscRows(
  rows: GscSearchAnalyticsRow[],
): Map<string, GscIndexedEntry> {
  const byQueryDeviceUrl = new Map<
    string,
    {
      query: string;
      device: "desktop" | "mobile";
      url: string;
      clicks: number;
      impressions: number;
      positionWeightedSum: number;
    }
  >();

  for (const row of rows) {
    const query = row.keys?.[0]?.trim();
    const page = row.keys?.[1]?.trim();
    if (!query || !page) continue;

    const device = normalizeGscDevice(row.keys?.[2]);
    if (device === "other") continue;

    const normalizedQuery = normalizeQueryText(query);
    const mapKey = `${normalizedQuery}::${device}::${page}`;
    const existing = byQueryDeviceUrl.get(mapKey);
    if (existing) {
      existing.clicks += row.clicks;
      existing.impressions += row.impressions;
      existing.positionWeightedSum += row.position * row.impressions;
    } else {
      byQueryDeviceUrl.set(mapKey, {
        query,
        device,
        url: page,
        clicks: row.clicks,
        impressions: row.impressions,
        positionWeightedSum: row.position * row.impressions,
      });
    }
  }

  const grouped = new Map<string, GscIndexedEntry>();
  for (const item of byQueryDeviceUrl.values()) {
    const normalizedQuery = normalizeQueryText(item.query);
    const groupKey = `${normalizedQuery}::${item.device}`;
    const entry = grouped.get(groupKey) ?? {
      displayQuery: item.query,
      device: item.device,
      normalizedQuery,
      urls: [],
    };
    entry.urls.push({
      url: item.url,
      clicks: item.clicks,
      impressions: item.impressions,
      position:
        item.impressions > 0 ? item.positionWeightedSum / item.impressions : 0,
      ctr: item.impressions > 0 ? item.clicks / item.impressions : 0,
    });
    grouped.set(groupKey, entry);
  }
  return grouped;
}

export function accumulateUrls(
  gscUrls: GscAggregatedUrl[],
  rankSnapshots: CannibalizationRankSnapshotRow[],
) {
  const urlMap = new Map<string, UrlAccumulator>();
  const getOrCreate = (url: string): UrlAccumulator => {
    const existing = urlMap.get(url);
    if (existing) return existing;
    const created: UrlAccumulator = {
      url,
      gscClicks: 0,
      gscImpressions: 0,
      gscPositionWeightedSum: 0,
      hasGsc: false,
      rankAppearances: 0,
      rankBestPosition: null,
      rankLatestPosition: null,
      rankLatestSeenAt: null,
      isLatestRankWinner: false,
    };
    urlMap.set(url, created);
    return created;
  };

  let gscTotalClicksValue = 0;
  let gscTotalImpressionsValue = 0;
  for (const row of gscUrls) {
    const entry = getOrCreate(row.url);
    entry.hasGsc = true;
    entry.gscClicks += row.clicks;
    entry.gscImpressions += row.impressions;
    entry.gscPositionWeightedSum += row.position * row.impressions;
    gscTotalClicksValue += row.clicks;
    gscTotalImpressionsValue += row.impressions;
  }

  const orderedSnapshots = sort(rankSnapshots, (a, b) =>
    a.checkedAt.localeCompare(b.checkedAt),
  );
  const snapshotsWithUrl = orderedSnapshots.filter(
    (s): s is CannibalizationRankSnapshotRow & { url: string } =>
      typeof s.url === "string" && s.url.trim().length > 0,
  );

  let switchCount = 0;
  let prevUrl: string | null = null;
  for (const snap of snapshotsWithUrl) {
    const entry = getOrCreate(snap.url);
    entry.rankAppearances += 1;
    if (
      snap.position !== null &&
      (entry.rankBestPosition === null ||
        snap.position < entry.rankBestPosition)
    ) {
      entry.rankBestPosition = snap.position;
    }
    entry.rankLatestPosition = snap.position;
    entry.rankLatestSeenAt = snap.checkedAt;
    if (prevUrl !== null && prevUrl !== snap.url) switchCount += 1;
    prevUrl = snap.url;
  }

  const latestSnapshot = orderedSnapshots[orderedSnapshots.length - 1] ?? null;
  const previousSnapshot =
    orderedSnapshots[orderedSnapshots.length - 2] ?? null;
  const latestRankUrl = latestSnapshot?.url ?? null;
  if (latestRankUrl) {
    const winner = urlMap.get(latestRankUrl);
    if (winner) winner.isLatestRankWinner = true;
  }

  return {
    urlMap,
    gscTotalClicksValue,
    gscTotalImpressionsValue,
    orderedSnapshots,
    snapshotsWithUrl,
    switchCount,
    latestSnapshot,
    previousSnapshot,
    latestRankUrl,
  };
}
