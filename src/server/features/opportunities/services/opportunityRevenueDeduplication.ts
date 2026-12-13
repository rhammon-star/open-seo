import { sort } from "remeda";
import type {
  OpportunityItem,
  OpportunityRevenueSummary,
} from "@/types/schemas/opportunities";

const TRACKING_PARAM_PREFIXES = ["utm_", "mc_"];
const TRACKING_PARAMS = new Set([
  "gclid",
  "fbclid",
  "yclid",
  "msclkid",
  "_ga",
  "_gl",
  "ref",
  "srsltid",
]);

/** Normalizes GA4, GSC, and audit URLs to host+path(+non-tracking query). */
export function normalizeOpportunityUrlKey(
  rawUrl: string | null,
): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed === "(not set)" || trimmed.startsWith("/")) {
    return null;
  }
  try {
    const url = new URL(
      trimmed.includes("://") ? trimmed : `https://${trimmed}`,
    );
    let host = url.hostname.toLowerCase().replace(/^www\./, "");
    const defaultPort =
      (url.protocol === "http:" && url.port === "80") ||
      (url.protocol === "https:" && url.port === "443");
    if (url.port && !defaultPort) host += `:${url.port}`;
    const path = (url.pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
    const kept = new URLSearchParams();
    for (const [key, value] of url.searchParams.entries()) {
      const lower = key.toLowerCase();
      const tracking =
        TRACKING_PARAMS.has(lower) ||
        TRACKING_PARAM_PREFIXES.some((prefix) => lower.startsWith(prefix));
      if (!tracking) kept.append(key, value);
    }
    kept.sort();
    const query = kept.toString();
    return `${host}${path}${query ? `?${query}` : ""}`;
  } catch {
    return null;
  }
}

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function itemUrlKeys(item: OpportunityItem): string[] {
  if (item.action === "create") return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [item.suggestedUrl, ...item.conflictUrls]) {
    const key = normalizeOpportunityUrlKey(raw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

/** Prevents double-counting observed or estimated sales on the same URL or product. */
export function applySalesDeduplication(items: OpportunityItem[]): {
  items: OpportunityItem[];
  deduplicatedCount: number;
} {
  const claimOrder = sort(
    items.map((item, idx) => ({ item, idx })),
    (a, b) =>
      Number(Boolean(b.item.revenue?.estimate)) -
        Number(Boolean(a.item.revenue?.estimate)) ||
      b.item.priority - a.item.priority ||
      (b.item.revenue?.estimate?.revenue.base ?? -1) -
        (a.item.revenue?.estimate?.revenue.base ?? -1) ||
      a.item.keyword.localeCompare(b.item.keyword, "pt-BR"),
  );

  const claimedUrls = new Map<string, { key: string; keyword: string }>();
  const claimedProducts = new Map<string, { key: string; keyword: string }>();
  const out = items.map((item) => ({ ...item }));
  let deduplicatedCount = 0;

  for (const { item, idx } of claimOrder) {
    if (!item.revenue) continue;
    const urls = itemUrlKeys(item);
    const productKey = item.product?.id.trim().toLowerCase() ?? null;
    const urlOwner = urls.map((u) => claimedUrls.get(u)).find(Boolean);
    const prodOwner = productKey ? claimedProducts.get(productKey) : undefined;
    const owner = urlOwner ?? prodOwner;

    if (owner) {
      const matchType = urlOwner ? "url" : "product";
      deduplicatedCount += 1;
      out[idx] = {
        ...item,
        revenue: {
          ...item.revenue,
          estimate: null,
          deduplication: {
            isDuplicate: true,
            primaryKey: owner.key,
            primaryKeyword: owner.keyword,
            matchType,
            reason:
              matchType === "product"
                ? `Vendas do produto ${item.product?.id} já atribuídas a "${owner.keyword}" para evitar dupla contagem.`
                : `Vendas desta URL já atribuídas a "${owner.keyword}" para evitar dupla contagem.`,
          },
        },
      };
      continue;
    }

    if (item.revenue.observed !== null || item.revenue.estimate !== null) {
      const claim = { key: item.key, keyword: item.keyword };
      for (const u of urls) claimedUrls.set(u, claim);
      if (productKey) claimedProducts.set(productKey, claim);
    }
    out[idx] = {
      ...item,
      revenue: {
        ...item.revenue,
        deduplication: {
          isDuplicate: false,
          primaryKey: null,
          primaryKeyword: null,
          matchType: null,
          reason: null,
        },
      },
    };
  }

  return { items: out, deduplicatedCount };
}

export function summarizeOpportunityRevenue(input: {
  items: OpportunityItem[];
  deduplicatedCount: number;
  currencyCode: string;
  periodStart: string;
  periodEnd: string;
}): OpportunityRevenueSummary {
  let ga4MatchedOpportunities = 0;
  let gscMatchedOpportunities = 0;
  let totalObservedRevenue = 0;
  let estMin = 0;
  let estBase = 0;
  let estMax = 0;
  let hasEstimate = false;

  for (const item of input.items) {
    const rev = item.revenue;
    if (!rev) continue;
    if (rev.observed && rev.observed.sessions > 0) ga4MatchedOpportunities += 1;
    if (rev.observed && rev.observed.gscImpressions !== null) {
      gscMatchedOpportunities += 1;
    }
    if (rev.deduplication?.isDuplicate) continue;
    if (rev.observed) totalObservedRevenue += rev.observed.revenue;
    if (rev.estimate) {
      hasEstimate = true;
      estMin += rev.estimate.revenue.min;
      estBase += rev.estimate.revenue.base;
      estMax += rev.estimate.revenue.max;
    }
  }

  return {
    status: "ready",
    currencyCode: input.currencyCode,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    ga4MatchedOpportunities,
    gscMatchedOpportunities,
    deduplicatedCount: input.deduplicatedCount,
    totalObservedRevenue: roundCurrency(totalObservedRevenue),
    totalEstimatedRevenue: hasEstimate
      ? {
          min: roundCurrency(estMin),
          base: roundCurrency(estBase),
          max: roundCurrency(estMax),
        }
      : null,
  };
}
