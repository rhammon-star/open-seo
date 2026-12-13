import { sort } from "remeda";
import { domainsMatch, tokenizeTopicText } from "@/shared/personalDifficulty";
import type { PersonalDifficultySerpItem } from "@/types/schemas/personalDifficulty";
import type { OnPageRecommendation } from "@/types/schemas/onPage";

export type OnPagePageSignals = {
  title: string | null;
  h1Count: number;
  wordCount: number;
  internalLinkCount: number;
};

export type OnPageOwnBacklinks = {
  referringDomains: number | null;
  backlinks: number | null;
} | null;

const TITLE_COVERAGE =
  "Apenas títulos e descrições do snapshot da SERP; o HTML dos concorrentes não foi lido.";
const NOT_READ =
  "Conteúdo, H1 e links internos das páginas do top 10 não foram coletados; não há comparação.";

function keywordCoverage(keyword: string, text: string | null): number {
  const tokens = tokenizeTopicText(keyword);
  if (tokens.length === 0) return 0;
  const textTokens = new Set(tokenizeTopicText(text ?? ""));
  return tokens.filter((t) => textTokens.has(t)).length / tokens.length;
}

/** Builds recommendations only from data already stored or cached. */
export function buildRecommendations(input: {
  keyword: string;
  targetDomain: string | null;
  page: OnPagePageSignals;
  serpItems: PersonalDifficultySerpItem[];
  ownBacklinks: OnPageOwnBacklinks;
}): OnPageRecommendation[] {
  const { keyword, page } = input;
  const competitors = sort(
    input.serpItems.filter(
      (i) =>
        i.rank <= 10 && !domainsMatch(i.domain || i.url, input.targetDomain),
    ),
    (a, b) => a.rank - b.rank,
  );
  const best = competitors.find((i) => keywordCoverage(keyword, i.title) === 1);
  const reference = best ?? competitors[0] ?? null;
  const ref = {
    referenceUrl: reference?.url || null,
    referenceRank: reference?.rank ?? null,
  };
  const out: OnPageRecommendation[] = [];

  // Title
  const ownCoverage = keywordCoverage(keyword, page.title);
  const competitorsWithTerm = competitors.filter(
    (i) => keywordCoverage(keyword, i.title) === 1,
  ).length;
  if (!page.title) {
    out.push({
      signal: "title",
      evidence: "A página não tem title registrado na auditoria.",
      ...ref,
      coverageLimit: TITLE_COVERAGE,
      action: `Criar um title contendo "${keyword}".`,
      status: "gap",
    });
  } else if (ownCoverage < 1 && competitorsWithTerm > 0) {
    out.push({
      signal: "title",
      evidence: `Title atual "${page.title}" cobre ${Math.round(ownCoverage * 100)}% dos termos; ${competitorsWithTerm} de ${competitors.length} títulos do top 10 cobrem 100%.`,
      ...ref,
      coverageLimit: TITLE_COVERAGE,
      action: `Incluir os termos de "${keyword}" no title, como a referência${reference ? ` (#${reference.rank})` : ""}.`,
      status: "gap",
    });
  } else {
    out.push({
      signal: "title",
      evidence: `Title atual "${page.title}" cobre ${Math.round(ownCoverage * 100)}% dos termos do alvo.`,
      ...ref,
      coverageLimit: TITLE_COVERAGE,
      action: "Nenhuma ação necessária no title.",
      status: competitors.length === 0 ? "unknown" : "ok",
    });
  }

  // H1 (only the count is stored; the text was not kept)
  out.push({
    signal: "h1",
    evidence: `A página tem ${page.h1Count} H1 na auditoria.`,
    ...ref,
    coverageLimit:
      "O texto do H1 não é armazenado pela auditoria e o H1 dos concorrentes não foi lido.",
    action:
      page.h1Count === 1
        ? `Conferir manualmente se o H1 reflete "${keyword}".`
        : page.h1Count === 0
          ? `Adicionar um H1 único alinhado a "${keyword}".`
          : "Manter apenas um H1 e alinhá-lo ao termo.",
    status: page.h1Count === 1 ? "unknown" : "gap",
  });

  // Content
  out.push({
    signal: "content",
    evidence: `A página tem ${page.wordCount} palavras.`,
    ...ref,
    coverageLimit: NOT_READ,
    action:
      page.wordCount < 300
        ? "Conteúdo curto: ampliar o texto e comparar manualmente com a referência."
        : "Sem comparação de profundidade possível; revisar manualmente a referência.",
    status: page.wordCount < 300 ? "gap" : "unknown",
  });

  // Internal links
  out.push({
    signal: "internal_links",
    evidence: `A página emite ${page.internalLinkCount} links internos.`,
    ...ref,
    coverageLimit:
      "Conta links de saída da página; links recebidos de outras páginas e os dos concorrentes não foram medidos.",
    action:
      page.internalLinkCount < 3
        ? `Adicionar links internos relevantes e apontar outras páginas para esta com âncora "${keyword}".`
        : "Sem comparação possível com o top 10.",
    status: page.internalLinkCount < 3 ? "gap" : "unknown",
  });

  // Backlinks
  const refBacklinks = competitors
    .map((i) => i.referringDomains)
    .filter((v): v is number => v !== null);
  const own = input.ownBacklinks?.referringDomains ?? null;
  if (own !== null && refBacklinks.length > 0) {
    const median =
      sort(refBacklinks, (a, b) => a - b)[
        Math.floor(refBacklinks.length / 2)
      ] ?? 0;
    const gap = own < median;
    out.push({
      signal: "backlinks",
      evidence: `Domínio com ${own} domínios de referência; mediana do top 10 com dados: ${median} (${refBacklinks.length} páginas).`,
      ...ref,
      coverageLimit:
        "Sinal no nível do domínio (histórico local/cache) comparado a dados por página da SERP; não é backlink da URL.",
      action: gap
        ? "Priorizar aquisição de links para esta página/seção."
        : "Autoridade do domínio compatível; sem ação de links.",
      status: gap ? "gap" : "ok",
    });
  } else {
    out.push({
      signal: "backlinks",
      evidence: "Sem dados de backlinks suficientes para comparar.",
      ...ref,
      coverageLimit:
        "Nenhum snapshot ou cache de backlinks disponível; nenhuma consulta paga foi feita.",
      action: "Rodar a análise de backlinks do domínio para habilitar o sinal.",
      status: "unknown",
    });
  }

  return out;
}
