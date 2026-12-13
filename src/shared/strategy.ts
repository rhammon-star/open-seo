import { normalizeQueryText } from "@/shared/cannibalization";
import {
  normalizeDomainInput,
  tokenizeTopicText,
} from "@/shared/personalDifficulty";
import type {
  StrategyCannibalizationSignal,
  StrategyConflict,
  StrategyGroupItem,
  StrategyGroupStatus,
  StrategyGroupingBasis,
  StrategyIntent,
  StrategyKeywordItem,
  StrategyPageType,
  StrategyTargetType,
} from "@/types/schemas/strategy";

export const STRATEGY_SERP_OVERLAP_THRESHOLD = 0.3;
export const STRATEGY_SERP_STRONG_OVERLAP_THRESHOLD = 0.5;

export const STRATEGY_INTENT_LABELS: Record<StrategyIntent, string> = {
  informational: "Informacional", commercial: "Comercial",
  transactional: "Transacional", navigational: "Navegacional", unknown: "Indefinida",
};

export const STRATEGY_PAGE_TYPE_LABELS: Record<StrategyPageType, string> = {
  category: "Categoria / listagem", product: "Produto / oferta",
  guide: "Guia / blog", comparison: "Comparativo",
  landing: "Landing / serviço", other: "Outra página",
};

export const STRATEGY_TARGET_TYPE_LABELS: Record<StrategyTargetType, string> = {
  existing: "URL existente", proposed: "URL proposta", unassigned: "Sem destino",
};

export const STRATEGY_STATUS_LABELS: Record<StrategyGroupStatus, string> = {
  draft: "Rascunho", planned: "Planejado", in_progress: "Em produção", published: "Publicado",
};

export const STRATEGY_GROUPING_BASIS_LABELS: Record<StrategyGroupingBasis, string> = {
  serp_overlap: "Sobreposição de SERP", tag_intent: "Tags + Intenção",
  lexical_intent: "Tema + Intenção", manual: "Manual",
};

const PAGE_TYPE_PREFIXES: Record<StrategyPageType, string> = {
  category: "/categorias/", product: "/produtos/", guide: "/blog/",
  comparison: "/comparativos/", landing: "/", other: "/",
};

function stripAccentsLower(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function slugifyStrategyTerm(value: string): string {
  return (
    stripAccentsLower(value)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "nova-pagina"
  );
}

export function normalizeStrategyTargetUrl(
  rawUrl: string | null | undefined,
  projectDomain?: string | null,
): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  const cleanDomain = normalizeDomainInput(projectDomain);
  let candidate = trimmed;

  if (candidate.startsWith("/")) {
    const pathOnly = candidate.split(/[?#]/)[0]?.toLowerCase() ?? "/";
    const path = pathOnly.length > 1 ? pathOnly.replace(/\/+$/, "") : "/";
    return cleanDomain ? `${cleanDomain}${path}` : path;
  }

  if (!/^https?:\/\//i.test(candidate)) {
    if (candidate.includes(".") && !candidate.includes(" ")) {
      candidate = `https://${candidate}`;
    } else {
      const raw = `/${candidate.replace(/^\/+/, "").split(/[?#]/)[0]?.toLowerCase() ?? ""}`;
      const path = raw.length > 1 ? raw.replace(/\/+$/, "") : "/";
      return cleanDomain ? `${cleanDomain}${path}` : path;
    }
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const rawPath = parsed.pathname.toLowerCase();
    return `${host}${rawPath.length > 1 ? rawPath.replace(/\/+$/, "") : "/"}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, "");
  }
}

export function buildProposedTargetUrl(input: {
  domain: string | null | undefined;
  pageType: StrategyPageType;
  primaryKeyword: string;
}): string {
  const path = `${PAGE_TYPE_PREFIXES[input.pageType]}${slugifyStrategyTerm(input.primaryKeyword)}`;
  const cleanDomain = normalizeDomainInput(input.domain);
  return cleanDomain ? `https://${cleanDomain}${path}` : path;
}

const TRANSACTIONAL_RE =
  /\b(comprar|preco|valor|loja|onde comprar|promocao|desconto|atacado|frete|orcamento|contratar|encomendar|venda|buy|price|shop|order)\b/;
const COMPARISON_RE =
  /\b(melhor|melhores|comparativo|versus|vs|vale a pena|avaliacao|review|top \d+|diferenca|ou |qual escolher|best|compare)\b/;
const INFORMATIONAL_RE =
  /\b(como|o que e|qual|quais|por que|quando|guia|dicas|tutorial|significado|para que serve|tabela|medidas|lavar|cuidados|beneficios|tipos de|how to|what is|guide)\b/;
const NAVIGATIONAL_RE =
  /\b(login|entrar|contato|telefone|whatsapp|site oficial|sac|rastreio)\b/;
const COMMERCIAL_RE =
  /\b(feminino|masculino|infantil|branco|preto|colorido|acinturado|bordado|personalizado|profissional|tecido|modelo|modelos|marca|marcas|kit|conjunto)\b/;

export function resolveStrategyIntent(
  keyword: string,
  storedIntent: string | null | undefined,
  projectDomainOrName?: string | null,
): StrategyIntent {
  if (
    storedIntent === "informational" || storedIntent === "commercial" ||
    storedIntent === "transactional" || storedIntent === "navigational"
  ) {
    return storedIntent;
  }
  const normalized = stripAccentsLower(keyword);
  const brandStem = projectDomainOrName
    ? stripAccentsLower(projectDomainOrName).replace(/^https?:\/\//, "").replace(/^www\./, "").split(".")[0]
    : "";
  if (NAVIGATIONAL_RE.test(normalized) || (brandStem && brandStem.length >= 4 && normalized.includes(brandStem))) {
    return "navigational";
  }
  if (INFORMATIONAL_RE.test(normalized)) return "informational";
  if (TRANSACTIONAL_RE.test(normalized)) return "transactional";
  if (COMPARISON_RE.test(normalized) || COMMERCIAL_RE.test(normalized)) return "commercial";
  return "unknown";
}

function inferPageTypeFromTags(tagNames: string[]): StrategyPageType | null {
  const joined = tagNames.map(stripAccentsLower).join(" ");
  if (!joined) return null;
  if (/\b(comparativo|vs|decisao)\b/.test(joined)) return "comparison";
  if (/\b(blog|guia|artigo|informacional|topo)\b/.test(joined)) return "guide";
  if (/\b(categoria|colecao|listagem|vitrine)\b/.test(joined)) return "category";
  if (/\b(produto|sku|modelo|ficha)\b/.test(joined)) return "product";
  if (/\b(landing|servico|b2b|atacado|comercial)\b/.test(joined)) return "landing";
  return null;
}

function inferPageTypeFromSerpUrls(serpUrls: string[]): StrategyPageType | null {
  if (serpUrls.length < 3) return null;
  const votes = new Map<StrategyPageType, number>();
  for (const rawUrl of serpUrls.slice(0, 10)) {
    const lower = rawUrl.toLowerCase();
    const vote: StrategyPageType | null = /\/(blog|guia|artigo|dicas|como-|revista|conteudo)\b/.test(lower)
      ? "guide"
      : /\/(comparativo|melhores|vs-|versus)\b/.test(lower)
        ? "comparison"
        : /\/(produto|produtos\/[^/]+-[0-9]|item|p\/|sku)\b/.test(lower)
          ? "product"
          : /\/(categoria|categorias|colecao|loja|c\/|departamento)\b/.test(lower)
            ? "category"
            : null;
    if (vote) votes.set(vote, (votes.get(vote) ?? 0) + 1);
  }
  let best: StrategyPageType | null = null;
  let bestCount = 0;
  for (const [type, count] of votes) {
    if (count > bestCount) [best, bestCount] = [type, count];
  }
  return bestCount >= 3 ? best : null;
}

export function inferStrategyPageType(input: {
  keyword: string;
  intent: StrategyIntent;
  serpUrls?: string[];
  tagNames?: string[];
}): StrategyPageType {
  const normalized = stripAccentsLower(input.keyword);
  if (COMPARISON_RE.test(normalized)) return "comparison";
  const fromTags = inferPageTypeFromTags(input.tagNames ?? []);
  if (fromTags) return fromTags;
  const fromSerp = inferPageTypeFromSerpUrls(input.serpUrls ?? []);
  if (fromSerp) return fromSerp;
  if (input.intent === "informational") return "guide";
  if (
    input.intent === "navigational" ||
    /\b(atacado|sob medida|corporativo|orcamento|b2b|personalizado|servico)\b/.test(normalized)
  ) {
    return "landing";
  }
  const tokens = tokenizeTopicText(normalized);
  if (input.intent === "transactional" && (tokens.length >= 4 || /\d/.test(normalized))) {
    return "product";
  }
  if (input.intent === "transactional" || input.intent === "commercial") return "category";
  return tokens.length <= 2 ? "category" : "other";
}

export function computeSerpOverlap(urlsA: string[], urlsB: string[]): number {
  const toSet = (urls: string[]) =>
    new Set(
      urls
        .slice(0, 10)
        .map((url) => normalizeStrategyTargetUrl(url))
        .filter((url): url is string => Boolean(url)),
    );
  const setA = toSet(urlsA);
  const setB = toSet(urlsB);
  const minSize = Math.min(setA.size, setB.size);
  if (minSize === 0) return 0;
  let shared = 0;
  for (const url of setA) {
    if (setB.has(url)) shared += 1;
  }
  return Math.round((shared / minSize) * 1000) / 1000;
}

export type ConflictGroupInput = {
  id: string;
  name: string;
  targetUrl: string | null;
  normalizedTargetUrl: string | null;
  keywords: Array<{ keyword: string; rankingUrl: string | null }>;
};

function collectDuplicateConflicts(
  groups: ConflictGroupInput[],
  byGroup: Map<string, StrategyConflict[]>,
): void {
  const byUrl = new Map<string, ConflictGroupInput[]>();
  for (const group of groups) {
    if (!group.normalizedTargetUrl) continue;
    const list = byUrl.get(group.normalizedTargetUrl) ?? [];
    list.push(group);
    byUrl.set(group.normalizedTargetUrl, list);
  }
  for (const [normalizedUrl, matches] of byUrl) {
    if (matches.length < 2) continue;
    for (const group of matches) {
      const others = matches.filter((o) => o.id !== group.id);
      byGroup.get(group.id)?.push({
        type: "duplicate_target_url",
        severity: "high",
        message: `Mesma URL de destino usada por ${others.map((o) => `"${o.name}"`).join(", ")}.`,
        relatedGroupIds: others.map((o) => o.id),
        relatedGroupNames: others.map((o) => o.name),
        conflictingUrls: [group.targetUrl ?? normalizedUrl],
        relatedCaseIds: [],
      });
    }
  }
}

function collectGroupRiskConflicts(
  group: ConflictGroupInput,
  signals: StrategyCannibalizationSignal[],
  projectDomain: string | null | undefined,
  conflicts: StrategyConflict[],
): void {
  const kwSet = new Set(group.keywords.map((kw) => normalizeQueryText(kw.keyword)));
  const matched = signals.filter(
    (s) =>
      kwSet.has(s.normalizedQuery) ||
      Boolean(group.normalizedTargetUrl && s.normalizedUrls.includes(group.normalizedTargetUrl)),
  );
  if (matched.length > 0) {
    const queries = matched.map((m) => m.query).slice(0, 3).join(", ");
    conflicts.push({
      type: "cannibalization_case",
      severity: matched.some((m) => m.severity === "high") ? "high" : "medium",
      message: `Canibalização ativa detectada (${matched.length} ${matched.length === 1 ? "caso" : "casos"}: ${queries}).`,
      relatedGroupIds: [],
      relatedGroupNames: [],
      conflictingUrls: [...new Set(matched.flatMap((m) => m.urls))].slice(0, 5),
      relatedCaseIds: matched.map((m) => m.caseId),
    });
  }

  const uniqueRanked = new Map<string, string>();
  for (const kw of group.keywords) {
    if (!kw.rankingUrl) continue;
    const norm = normalizeStrategyTargetUrl(kw.rankingUrl, projectDomain);
    if (norm && !uniqueRanked.has(norm)) uniqueRanked.set(norm, kw.rankingUrl);
  }

  if (uniqueRanked.size >= 2) {
    conflicts.push({
      type: "ranking_url_conflict",
      severity: "medium",
      message: `${uniqueRanked.size} URLs diferentes já ranqueiam para termos deste grupo; consolide para evitar canibalização.`,
      relatedGroupIds: [],
      relatedGroupNames: [],
      conflictingUrls: [...uniqueRanked.values()].slice(0, 4),
      relatedCaseIds: [],
    });
  } else if (group.normalizedTargetUrl && uniqueRanked.size === 1) {
    const [onlyNorm, onlyRaw] = [...uniqueRanked.entries()][0] ?? [];
    if (onlyNorm && onlyNorm !== group.normalizedTargetUrl) {
      conflicts.push({
        type: "ranking_url_conflict",
        severity: "medium",
        message: `Termos deste grupo já ranqueiam em outra URL (${onlyRaw}). Avalie redirecionar ou ajustar o destino.`,
        relatedGroupIds: [],
        relatedGroupNames: [],
        conflictingUrls: [onlyRaw],
        relatedCaseIds: [],
      });
    }
  }
}

export function detectStrategyConflicts(input: {
  groups: ConflictGroupInput[];
  cannibalizationSignals: StrategyCannibalizationSignal[];
  projectDomain?: string | null;
}): Map<string, StrategyConflict[]> {
  const byGroup = new Map<string, StrategyConflict[]>(
    input.groups.map((group) => [group.id, []]),
  );
  collectDuplicateConflicts(input.groups, byGroup);
  for (const group of input.groups) {
    collectGroupRiskConflicts(
      group,
      input.cannibalizationSignals,
      input.projectDomain,
      byGroup.get(group.id) ?? [],
    );
  }
  return byGroup;
}

export type StrategyGroupFilters = {
  search: string;
  intent: StrategyIntent | "all";
  pageType: StrategyPageType | "all";
  targetType: StrategyTargetType | "all";
  tagId: string;
  onlyConflicts: boolean;
};

export function filterStrategyGroups<
  T extends Pick<
    StrategyGroupItem,
    "name" | "intent" | "pageType" | "targetType" | "targetUrl" | "keywords" | "tags" | "conflicts"
  >,
>(groups: T[], filters: StrategyGroupFilters): T[] {
  const needle = stripAccentsLower(filters.search);
  return groups.filter((g) => {
    if (filters.intent !== "all" && g.intent !== filters.intent) return false;
    if (filters.pageType !== "all" && g.pageType !== filters.pageType) return false;
    if (filters.targetType !== "all" && g.targetType !== filters.targetType) return false;
    if (filters.tagId !== "all" && !g.tags.some((t) => t.id === filters.tagId)) return false;
    if (filters.onlyConflicts && g.conflicts.length === 0) return false;
    if (!needle) return true;
    const text = [
      g.name,
      g.targetUrl ?? "",
      ...g.keywords.map((kw: StrategyKeywordItem) => kw.keyword),
      ...g.tags.map((t) => t.name),
    ].join(" ");
    return stripAccentsLower(text).includes(needle);
  });
}
