import {
  AGENCY_PLAN_OFFER,
  BASE_PLAN_OFFER,
  PRO_PLAN_OFFER,
  type PlanOffer,
} from "@/client/features/billing/plan-offers";

// The tiers on openseo.so/pricing, with the same copy. Its "Get started"
// links highlight one with ?plan=. Annual prices are the hidden yearly plans
// in Autumn, which support sets up by email until checkout can sell them.
export const TIERS = {
  base: {
    offer: BASE_PLAN_OFFER,
    annualPriceUsd: 100,
    description: "Para o seu próprio site.",
    features: [
      "Pesquisa de palavras-chave, backlinks, monitoramento de posições e auditorias do site",
      "Visibilidade em IA, pesquisa de prompts e monitoramento",
      "Funciona dentro do Claude, Cursor e ChatGPT",
      "Dados gratuitos do Google Search Console",
    ],
  },
  pro: {
    offer: PRO_PLAN_OFFER,
    annualPriceUsd: 300,
    description: "Para freelancers e equipes em crescimento.",
    features: [
      "Tudo do Plano Base",
      "20% mais uso do que você paga",
      "Suporte prioritário por e-mail",
    ],
  },
  agency: {
    offer: AGENCY_PLAN_OFFER,
    annualPriceUsd: 2000,
    description: "Para agências com muitos clientes.",
    features: [
      "Tudo do Plano Pro",
      "20% mais uso do que você paga",
      "Canal dedicado no Slack Connect",
      "Capacitação em IA: ajuda prática para configurar agentes e fluxos de trabalho para sua equipe",
    ],
  },
} satisfies Record<
  string,
  {
    offer: PlanOffer;
    annualPriceUsd: number;
    description: string;
    features: string[];
  }
>;
export type Tier = keyof typeof TIERS;

export function isTier(value: unknown): value is Tier {
  return typeof value === "string" && Object.hasOwn(TIERS, value);
}
