import type {
  OpportunityAction,
  OpportunityFactorKey,
  OpportunityItem,
  OpportunityProductSource,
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
