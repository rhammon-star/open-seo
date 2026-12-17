import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { normalizeQueryText } from "@/shared/cannibalization";
import { formatOpportunityCurrency } from "@/shared/opportunities";
import {
  itemUrlKeys,
  normalizeOpportunityUrlKey,
  roundCurrency,
} from "@/server/features/opportunities/services/opportunityRevenueDeduplication";
import type {
  OpportunityItem,
  OpportunityObservedMetrics,
  OpportunityRevenue,
  OpportunityRevenueConfidence,
  OpportunityRevenueEstimate,
  OpportunityRevenueRange,
} from "@/types/schemas/opportunities";

type Ga4PageAggregate = {
  sessions: number;
  transactions: number;
  purchaseRevenue: number;
};

type GscQueryPageEntry = {
  queryNorm: string;
  clicks: number;
  impressions: number;
  position: number;
};

type GscItemMatch = {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number | null;
};

type ClicksModel = {
  monthlyDemand: number;
  currentCtr: number;
  currentCtrSource: "gsc" | "position_curve";
  effectivePosition: number | null;
  targetLabel: string;
  range: OpportunityRevenueRange;
};

function numField(
  row: Record<string, string | number | null>,
  key: string,
): number {
  const val = row[key];
  return typeof val === "number" && Number.isFinite(val) ? val : 0;
}

export function aggregateGa4LandingPages(
  rows: Array<Record<string, string | number | null>>,
): Map<string, Ga4PageAggregate> {
  const map = new Map<string, Ga4PageAggregate>();
  const realHosts = new Set<string>();
  const missingHostRows: Array<Record<string, string | number | null>> = [];

  for (const row of rows) {
    const host = typeof row.hostName === "string" ? row.hostName.trim() : "";
    const landing =
      typeof row.landingPage === "string" ? row.landingPage.trim() : "";
    if (!landing.startsWith("/")) continue;
    if (!host || host === "(not set)") {
      missingHostRows.push(row);
      continue;
    }
    const key = normalizeOpportunityUrlKey(`${host}${landing}`);
    if (!key) continue;
    const canonicalHost = key.split("/")[0];
    if (canonicalHost) realHosts.add(canonicalHost);
    const prev = map.get(key) ?? {
      sessions: 0,
      transactions: 0,
      purchaseRevenue: 0,
    };
    map.set(key, {
      sessions: prev.sessions + numField(row, "sessions"),
      transactions: prev.transactions + numField(row, "transactions"),
      purchaseRevenue: prev.purchaseRevenue + numField(row, "purchaseRevenue"),
    });
  }

  // Measurement Protocol purchase events without page_location arrive with
  // hostName="(not set)" while keeping the session landingPage. Merge their
  // transactions/revenue when all real-host rows belong to one canonical host.
  const fallbackHost =
    realHosts.size === 1 ? ([...realHosts][0] ?? null) : null;
  if (fallbackHost) {
    for (const row of missingHostRows) {
      const landing =
        typeof row.landingPage === "string" ? row.landingPage.trim() : "";
      const key = normalizeOpportunityUrlKey(`${fallbackHost}${landing}`);
      if (!key) continue;
      const prev = map.get(key);
      if (prev) {
        map.set(key, {
          sessions: prev.sessions,
          transactions: prev.transactions + numField(row, "transactions"),
          purchaseRevenue:
            prev.purchaseRevenue + numField(row, "purchaseRevenue"),
        });
      } else {
        map.set(key, {
          sessions: numField(row, "sessions"),
          transactions: numField(row, "transactions"),
          purchaseRevenue: numField(row, "purchaseRevenue"),
        });
      }
    }
  }

  return map;
}

export function aggregateGscQueryPages(
  rows: GscSearchAnalyticsRow[],
): Map<string, GscQueryPageEntry[]> {
  const map = new Map<string, GscQueryPageEntry[]>();
  for (const row of rows) {
    if (row.impressions <= 0) continue;
    const queryNorm = normalizeQueryText(row.keys?.[0] ?? "");
    const urlKey = normalizeOpportunityUrlKey(row.keys?.[1] ?? null);
    if (!queryNorm || !urlKey) continue;
    const list = map.get(urlKey) ?? [];
    list.push({
      queryNorm,
      clicks: row.clicks,
      impressions: row.impressions,
      position: row.position,
    });
    map.set(urlKey, list);
  }
  return map;
}

function matchGscForItem(
  item: OpportunityItem,
  urlKeys: string[],
  gscByUrl: Map<string, GscQueryPageEntry[]>,
): GscItemMatch | null {
  if (urlKeys.length === 0 || gscByUrl.size === 0) return null;
  const queries = new Set(
    [item.keyword, ...item.relatedKeywords]
      .map(normalizeQueryText)
      .filter(Boolean),
  );
  let clicks = 0;
  let impressions = 0;
  let weightedPos = 0;
  let matched = false;

  for (const urlKey of urlKeys) {
    for (const entry of gscByUrl.get(urlKey) ?? []) {
      if (!queries.has(entry.queryNorm)) continue;
      matched = true;
      clicks += entry.clicks;
      impressions += entry.impressions;
      weightedPos += entry.position * entry.impressions;
    }
  }
  if (!matched) return null;
  return {
    clicks,
    impressions,
    ctr: impressions > 0 ? clicks / impressions : 0,
    position:
      impressions > 0
        ? Math.round((weightedPos / impressions) * 10) / 10
        : null,
  };
}

function expectedCtrAtPosition(position: number | null): number {
  if (position === null || position <= 0) return 0.003;
  const table = [
    0.28, 0.15, 0.1, 0.07, 0.055, 0.042, 0.032, 0.025, 0.02, 0.016,
  ];
  const rounded = Math.round(position);
  if (rounded <= 10) return table[Math.max(0, rounded - 1)] ?? 0.016;
  if (rounded <= 20) return Math.max(0.005, 0.014 - (rounded - 11) * 0.001);
  return 0.003;
}

function targetCtrBand(position: number | null, currentCtr: number) {
  if (position === null || position > 10) {
    return { min: 0.032, base: 0.055, max: 0.1, label: "top 7–3" };
  }
  if (position > 5)
    return { min: 0.055, base: 0.1, max: 0.15, label: "top 5–2" };
  if (position > 3)
    return { min: 0.1, base: 0.15, max: 0.28, label: "top 3–1" };
  if (position > 1) {
    const stepUp = expectedCtrAtPosition(Math.max(1, Math.floor(position) - 1));
    return {
      min: Math.max(currentCtr, stepUp),
      base: Math.max(currentCtr, 0.15),
      max: 0.28,
      label: "top 2–1",
    };
  }
  const headroom = Math.max(0, 0.28 - currentCtr);
  return {
    min: currentCtr,
    base: currentCtr + headroom * 0.25,
    max: currentCtr + headroom * 0.5,
    label: "otimização de CTR no #1",
  };
}

function estimateIncrementalClicks(input: {
  searchVolume: number | null;
  targetPosition: number | null;
  gscMatch: GscItemMatch | null;
  periodDays: number;
}): ClicksModel | null {
  const monthlyGscImpr = input.gscMatch
    ? (input.gscMatch.impressions * 30) / Math.max(1, input.periodDays)
    : 0;
  const monthlyDemand = Math.max(
    input.searchVolume ?? 0,
    Math.round(monthlyGscImpr),
  );
  if (monthlyDemand <= 0) return null;

  const effectivePosition =
    input.targetPosition ?? input.gscMatch?.position ?? null;
  const useGscCtr = Boolean(input.gscMatch && input.gscMatch.impressions >= 20);
  const currentCtr =
    useGscCtr && input.gscMatch
      ? Math.min(0.45, Math.max(0, input.gscMatch.ctr))
      : expectedCtrAtPosition(effectivePosition);
  const band = targetCtrBand(effectivePosition, currentCtr);

  const min = Math.round(monthlyDemand * Math.max(0, band.min - currentCtr));
  const base = Math.max(
    min,
    Math.round(monthlyDemand * Math.max(0, band.base - currentCtr)),
  );
  const max = Math.max(
    base,
    Math.round(monthlyDemand * Math.max(0, band.max - currentCtr)),
  );

  return {
    monthlyDemand,
    currentCtr,
    currentCtrSource: useGscCtr ? "gsc" : "position_curve",
    effectivePosition,
    targetLabel: band.label,
    range: { min, base, max },
  };
}

function scoreConfidence(input: {
  ga4: Ga4PageAggregate;
  gscMatch: GscItemMatch | null;
  hasDemand: boolean;
  hasPosition: boolean;
  hasLimitedData: boolean;
}): { level: OpportunityRevenueConfidence; score: number } {
  let score = 0;
  if (input.ga4.transactions >= 10 && input.ga4.sessions >= 100) score += 45;
  else if (input.ga4.transactions >= 3 && input.ga4.sessions >= 30) score += 30;
  else score += 15;

  if (input.gscMatch && input.gscMatch.impressions >= 50) score += 30;
  else if (input.gscMatch) score += 20;
  else score += 10;

  if (input.hasDemand && input.hasPosition) score += 25;
  else if (input.hasDemand || input.hasPosition) score += 12;

  if (input.hasLimitedData) score -= 20;
  const clamped = Math.max(0, Math.min(100, score));
  const level: OpportunityRevenueConfidence =
    clamped >= 70 ? "high" : clamped >= 45 ? "medium" : "low";
  return { level, score: clamped };
}

function formatPct(value: number): string {
  return `${(value * 100).toFixed(1).replace(".", ",")}%`;
}

export function buildItemRevenue(input: {
  item: OpportunityItem;
  ga4ByUrl: Map<string, Ga4PageAggregate>;
  gscByUrl: Map<string, GscQueryPageEntry[]>;
  currencyCode: string;
  periodStart: string;
  periodEnd: string;
  periodDays: number;
  hasLimitedData: boolean;
}): OpportunityRevenue | null {
  const urlKeys = itemUrlKeys(input.item);
  if (urlKeys.length === 0) return null;

  let sessions = 0;
  let transactions = 0;
  let purchaseRevenue = 0;
  let ga4Matched = false;

  for (const key of urlKeys) {
    const row = input.ga4ByUrl.get(key);
    if (!row) continue;
    ga4Matched = true;
    sessions += row.sessions;
    transactions += row.transactions;
    purchaseRevenue += row.purchaseRevenue;
  }
  const gscMatch = matchGscForItem(input.item, urlKeys, input.gscByUrl);
  if (!ga4Matched && !gscMatch) return null;

  const conversionRate = sessions > 0 ? transactions / sessions : null;
  const averageTicket =
    transactions > 0 ? purchaseRevenue / transactions : null;
  const observed: OpportunityObservedMetrics = {
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    sessions,
    transactions,
    revenue: roundCurrency(purchaseRevenue),
    conversionRate,
    averageTicket: averageTicket !== null ? roundCurrency(averageTicket) : null,
    gscClicks: gscMatch?.clicks ?? null,
    gscImpressions: gscMatch?.impressions ?? null,
    gscCtr: gscMatch?.ctr ?? null,
    gscPosition: gscMatch?.position ?? null,
  };

  let estimate: OpportunityRevenueEstimate | null = null;
  if (
    conversionRate !== null &&
    averageTicket !== null &&
    conversionRate > 0 &&
    averageTicket > 0
  ) {
    const clicks = estimateIncrementalClicks({
      searchVolume: input.item.searchVolume,
      targetPosition: input.item.targetPosition,
      gscMatch,
      periodDays: input.periodDays,
    });
    if (clicks) {
      const confidence = scoreConfidence({
        ga4: { sessions, transactions, purchaseRevenue },
        gscMatch,
        hasDemand: input.item.searchVolume !== null,
        hasPosition: clicks.effectivePosition !== null,
        hasLimitedData: input.hasLimitedData,
      });
      estimate = {
        currencyCode: input.currencyCode,
        incrementalClicks: clicks.range,
        revenue: {
          min: roundCurrency(clicks.range.min * conversionRate * averageTicket),
          base: roundCurrency(
            clicks.range.base * conversionRate * averageTicket,
          ),
          max: roundCurrency(clicks.range.max * conversionRate * averageTicket),
        },
        conversionRate,
        averageTicket: roundCurrency(averageTicket),
        rateSource: "landing_page",
        confidence: confidence.level,
        confidenceScore: confidence.score,
        assumptions: [
          `Demanda base: ${clicks.monthlyDemand.toLocaleString("pt-BR")} buscas/mês (CTR atual ${formatPct(clicks.currentCtr)} via ${clicks.currentCtrSource === "gsc" ? "GSC" : "curva de posição"}).`,
          `Cliques incrementais (${clicks.targetLabel}): +${clicks.range.min.toLocaleString("pt-BR")} a +${clicks.range.max.toLocaleString("pt-BR")}/mês (base +${clicks.range.base.toLocaleString("pt-BR")}).`,
          `Conversão da landing page (GA4): ${formatPct(conversionRate)} (${transactions} transações em ${sessions.toLocaleString("pt-BR")} sessões).`,
          `Ticket médio observado: ${formatOpportunityCurrency(averageTicket, input.currencyCode)} (receita observada separada: ${formatOpportunityCurrency(purchaseRevenue, input.currencyCode)}).`,
        ],
      };
    }
  }

  return {
    currencyCode: input.currencyCode,
    observed,
    estimate,
    deduplication: null,
  };
}
