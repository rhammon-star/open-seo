export type CreditFeature =
  | "keyword_research"
  | "domain_overview"
  | "backlinks"
  | "site_audit"
  | "rank_tracking"
  | "ai_citations"
  | "ai_prompt_responses"
  | "local_seo"
  | "agent";

const CREDIT_FEATURE_LABELS: Record<string, string> = {
  keyword_research: "Pesquisa de palavras-chave",
  domain_overview: "Visão geral do domínio",
  backlinks: "Backlinks",
  site_audit: "Auditoria do site",
  rank_tracking: "Monitoramento de posições",
  ai_citations: "Citações em IA",
  ai_prompt_responses: "Respostas de prompts em IA",
  ai_search: "Busca com IA",
  local_seo: "SEO local",
  // The onboarding chat is gone, but historical usage events still carry this
  // key — keep the label so old billing breakdowns don't render "Other".
  onboarding: "Primeiros passos",
  agent: "Agente SAM",
};

export function creditFeatureLabel(key: string) {
  return CREDIT_FEATURE_LABELS[key] ?? "Outro";
}
