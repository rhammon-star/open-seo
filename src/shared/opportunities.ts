import { sort } from "remeda";
import type {
  OpportunityAction,
  OpportunityFactor,
  OpportunityFactorKey,
  OpportunityItem,
  OpportunityProductSource,
  OpportunityRevenueConfidence,
  OpportunityRevenueRateSource,
  OpportunitySortBy,
  OpportunitySource,
} from "@/types/schemas/opportunities";

export const OPPORTUNITY_ACTION_LABELS: Record<OpportunityAction, string> = {
  create: "Criar",
  improve: "Melhorar",
  consolidate: "Consolidar",
};

export const OPPORTUNITY_FACTOR_LABELS: Record<OpportunityFactorKey, string> =
  {
    demand: "Demanda",
    chance: "Chance",
    confidence: "Confiança",
  };

export const OPPORTUNITY_SOURCE_LABELS: Record<OpportunitySource, string> = {
  keyword_gap: "Lacunas",
  cannibalization: "Canibalização",
  personal_difficulty: "Dificuldade pessoal",
  on_page: "Auditoria on-page",
};

export const OPPORTUNITY_PRODUCT_SOURCE_LABELS: Record<
  OpportunityProductSource,
  string
> = {
  sku_param: "SKU/parâmetro",
  slug_id: "ID na URL",
  product_slug: "Slug de produto",
};

export const OPPORTUNITY_SORT_LABELS: Record<OpportunitySortBy, string> = {
  seo_priority: "Prioridade SEO",
  estimated_revenue: "Receita estimada",
};

export const OPPORTUNITY_REVENUE_CONFIDENCE_LABELS: Record<
  OpportunityRevenueConfidence,
  string
> = {
  high: "Alta",
  medium: "Média",
  low: "Baixa",
};

export const OPPORTUNITY_REVENUE_RATE_SOURCE_LABELS: Record<
  OpportunityRevenueRateSource,
  string
> = {
  landing_page: "Landing page (GA4)",
  site_average: "Média orgânica do site (GA4)",
};

export type OpportunityActionFilter = "all" | OpportunityAction;

export function filterOpportunityItems(
  items: OpportunityItem[],
  filter: {
    action: OpportunityActionFilter;
    onlyWithProduct: boolean;
  },
): OpportunityItem[] {
  return items.filter((item) => {
    if (filter.action !== "all" && item.action !== filter.action) return false;
    if (filter.onlyWithProduct && item.product === null) return false;
    return true;
  });
}

function factorScoreOrNeg(
  item: OpportunityItem,
  key: OpportunityFactor["key"],
): number {
  return item.factors.find((f) => f.key === key)?.score ?? -1;
}

function estimatedRevenueForSort(item: OpportunityItem): number {
  if (!item.revenue?.estimate) return -1;
  if (item.revenue.deduplication?.isDuplicate) return -1;
  return item.revenue.estimate.revenue.base;
}

function compareSeoPriority(a: OpportunityItem, b: OpportunityItem): number {
  return (
    b.priority - a.priority ||
    factorScoreOrNeg(b, "demand") - factorScoreOrNeg(a, "demand") ||
    factorScoreOrNeg(b, "chance") - factorScoreOrNeg(a, "chance") ||
    factorScoreOrNeg(b, "confidence") - factorScoreOrNeg(a, "confidence") ||
    (b.searchVolume ?? -1) - (a.searchVolume ?? -1) ||
    a.keyword.localeCompare(b.keyword, "pt-BR")
  );
}

/**
 * Orders opportunities by SEO priority or estimated incremental revenue.
 * When GA4 is disconnected or items have no revenue estimate, estimated_revenue
 * falls back cleanly to the exact SEO priority order.
 */
export function sortOpportunityItems(
  items: OpportunityItem[],
  sortBy: OpportunitySortBy,
): OpportunityItem[] {
  if (sortBy === "estimated_revenue") {
    return sort(
      items,
      (a, b) =>
        estimatedRevenueForSort(b) - estimatedRevenueForSort(a) ||
        compareSeoPriority(a, b),
    );
  }
  return sort(items, compareSeoPriority);
}

export function formatOpportunityCurrency(
  value: number,
  currencyCode: string,
): string {
  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currencyCode} ${Math.round(value).toLocaleString("pt-BR")}`;
  }
}
