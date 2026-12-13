import { normalizeQueryText } from "@/shared/cannibalization";
import type { CannibalizationPageRole } from "@/types/schemas/cannibalization";

const TRACKING_AND_NOISE_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "gclid",
  "gbraid",
  "wbraid",
  "fbclid",
  "msclkid",
  "yclid",
  "srsltid",
  "_gl",
  "_ga",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_src",
  "sort",
  "order",
  "orderby",
  "dir",
  "limit",
  "view",
  "page",
  "p",
  "amp",
]);

const VARIANT_PARAM_KEYS = new Set([
  "cor",
  "cores",
  "color",
  "colors",
  "colour",
  "tamanho",
  "tamanhos",
  "tam",
  "size",
  "sizes",
  "variacao",
  "variant",
  "attribute_pa_cor",
  "attribute_pa_tamanho",
]);

const COLOR_TOKENS = new Set([
  "branco",
  "branca",
  "preto",
  "preta",
  "azul",
  "marinho",
  "celeste",
  "turquesa",
  "rosa",
  "rose",
  "pink",
  "verde",
  "musgo",
  "militar",
  "cinza",
  "chumbo",
  "grafite",
  "bege",
  "nude",
  "creme",
  "areia",
  "vinho",
  "bordo",
  "marsala",
  "lilas",
  "lavanda",
  "roxo",
  "roxa",
  "vermelho",
  "vermelha",
  "amarelo",
  "amarela",
  "laranja",
  "coral",
  "terracota",
  "prata",
  "dourado",
  "dourada",
  "off",
  "white",
  "black",
  "navy",
  "blue",
  "green",
  "gray",
  "grey",
  "beige",
  "red",
  "yellow",
  "purple",
  "burgundy",
]);

const MULTI_CHAR_SIZE_TOKENS = new Set([
  "pp",
  "gg",
  "xg",
  "xgg",
  "eg",
  "egg",
  "g1",
  "g2",
  "g3",
  "g4",
  "xs",
  "xl",
  "xxl",
  "2xl",
  "3xl",
  "plus",
  "tamanho",
  "tamanhos",
  "tam",
  "size",
  "juvenil",
  "infantil",
]);

const SINGLE_CHAR_SIZE_TOKENS = new Set(["p", "m", "g", "s", "l"]);
const SIZE_COMPOUND_PATTERNS = [/plus[-_]?size/i, /sob[-_]?medida/i];

const INFORMATIONAL_PATH_MARKERS = [
  "/blog",
  "/artigo",
  "/artigos",
  "/dica",
  "/dicas",
  "/guia",
  "/guias",
  "/faq",
  "/duvidas",
  "/revista",
  "/conteudo",
  "/como-",
  "/o-que-e-",
  "/qual-melhor-",
  "/diferenca-entre-",
];

const CATEGORY_PATH_MARKERS = [
  "/categoria",
  "/categorias",
  "/colecao",
  "/colecoes",
  "/collection",
  "/collections",
  "/departamento",
  "/departamentos",
  "/c/",
  "/catalogo",
];

const PRODUCT_PATH_MARKERS = [
  "/produto/",
  "/produtos/",
  "/product/",
  "/products/",
  "/p/",
];

function safeParseUrl(rawUrl: string): URL | null {
  try {
    return new URL(rawUrl);
  } catch {
    try {
      return new URL(`https://${rawUrl}`);
    } catch {
      return null;
    }
  }
}

function tokenizeNormalized(text: string): string[] {
  return normalizeQueryText(text)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0);
}

/**
 * Canonical technical normalization used to detect URL duplication.
 * Strips protocol, `www.`, trailing slash, path case, tracking/sort/pagination
 * query parameters, and `/index.*` or `/amp` suffixes, while preserving
 * meaningful variant query parameters (e.g. `cor`, `tamanho`).
 */
export function normalizeUrlForDuplicationKey(rawUrl: string): string {
  const parsed = safeParseUrl(rawUrl);
  if (!parsed) {
    return rawUrl.trim().toLowerCase().replace(/\/+$/, "");
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  let pathname = parsed.pathname.toLowerCase();
  pathname = pathname.replace(/\/index\.(html?|php|aspx?)$/i, "");
  pathname = pathname.replace(/\/amp\/?$/i, "");
  pathname = pathname.replace(/\/+$/, "") || "/";

  const keptParams: Array<[string, string]> = [];
  for (const [key, value] of parsed.searchParams.entries()) {
    const lowerKey = key.toLowerCase();
    if (
      TRACKING_AND_NOISE_PARAMS.has(lowerKey) ||
      lowerKey.startsWith("utm_")
    ) {
      continue;
    }
    keptParams.push([lowerKey, value.toLowerCase()]);
  }
  keptParams.sort(([a], [b]) => a.localeCompare(b));
  const queryString =
    keptParams.length > 0
      ? `?${keptParams.map(([k, v]) => `${k}=${v}`).join("&")}`
      : "";

  return `${host}${pathname}${queryString}`;
}

export function normalizeCloneSlugKey(rawUrl: string): string {
  const canonical = normalizeUrlForDuplicationKey(rawUrl);
  const [withoutQuery] = canonical.split("?");
  return (withoutQuery ?? canonical).replace(
    /(?:-(?:\d+|copia|copy|v\d+))+$/i,
    "",
  );
}

export function describeDuplicationSignals(urls: string[]): string[] {
  if (urls.length < 2) return [];
  const parsedList = urls
    .map((raw) => ({ raw, parsed: safeParseUrl(raw) }))
    .filter((item): item is { raw: string; parsed: URL } =>
      Boolean(item.parsed),
    );
  if (parsedList.length < 2) return [];

  const reasons: string[] = [];
  if (new Set(parsedList.map((u) => u.parsed.protocol)).size > 1) {
    reasons.push("protocolo (http vs https)");
  }
  if (
    new Set(
      parsedList.map((u) => u.parsed.hostname.toLowerCase().startsWith("www.")),
    ).size > 1
  ) {
    reasons.push("subdomínio www vs raiz");
  }
  if (
    new Set(
      parsedList.map(
        (u) => u.parsed.pathname !== "/" && u.parsed.pathname.endsWith("/"),
      ),
    ).size > 1
  ) {
    reasons.push("barra final (/)");
  }
  const pathCases = new Set(parsedList.map((u) => u.parsed.pathname));
  const lowerPathCases = new Set(
    parsedList.map((u) => u.parsed.pathname.toLowerCase()),
  );
  if (pathCases.size > lowerPathCases.size) {
    reasons.push("diferença de maiúsculas/minúsculas");
  }
  const hasNoiseParams = parsedList.some((u) =>
    Array.from(u.parsed.searchParams.keys()).some(
      (k) =>
        TRACKING_AND_NOISE_PARAMS.has(k.toLowerCase()) ||
        k.toLowerCase().startsWith("utm_"),
    ),
  );
  if (hasNoiseParams) {
    reasons.push("parâmetros de rastreamento, ordenação ou paginação");
  }
  if (
    parsedList.some((u) =>
      /\/(?:amp|index\.(?:html?|php))\/?$/i.test(u.parsed.pathname),
    )
  ) {
    reasons.push("sufixo /amp ou /index");
  }
  if (
    new Set(urls.map(normalizeCloneSlugKey)).size <
    new Set(urls.map(normalizeUrlForDuplicationKey)).size
  ) {
    reasons.push("slug duplicado com sufixo numérico/cópia");
  }
  return reasons;
}

export type UrlIntentInspection = {
  normalizedUrl: string;
  pageRole: CannibalizationPageRole;
  variantAttributes: {
    colors: string[];
    sizes: string[];
    queryParams: string[];
  };
  hasVariantSignals: boolean;
};

function inferPageRole(
  pathname: string,
  hasVariantSignals: boolean,
): CannibalizationPageRole {
  if (pathname === "/" || pathname === "") return "homepage";
  if (INFORMATIONAL_PATH_MARKERS.some((marker) => pathname.includes(marker))) {
    return "informational";
  }
  if (hasVariantSignals) return "variant";
  if (CATEGORY_PATH_MARKERS.some((marker) => pathname.includes(marker))) {
    return "category";
  }
  if (
    PRODUCT_PATH_MARKERS.some((marker) => pathname.includes(marker)) ||
    /-\d{4,}$/.test(pathname.replace(/\/+$/, ""))
  ) {
    return "product";
  }
  if (pathname.split("/").filter(Boolean).length <= 2) {
    return "category";
  }
  return "other";
}

export function inspectUrlIntentAndVariants(
  rawUrl: string,
  query: string,
): UrlIntentInspection {
  const normalizedUrl = normalizeUrlForDuplicationKey(rawUrl);
  const parsed = safeParseUrl(rawUrl);
  const pathname = (parsed?.pathname ?? rawUrl).toLowerCase();
  const queryTokens = new Set(tokenizeNormalized(query));

  const pathTokens = tokenizeNormalized(pathname);
  const colors = new Set<string>();
  const sizes = new Set<string>();
  const variantQueryParams = new Set<string>();

  for (const pattern of SIZE_COMPOUND_PATTERNS) {
    const match = pathname.match(pattern);
    if (match && !queryTokens.has("plus") && !queryTokens.has("size")) {
      sizes.add(normalizeQueryText(match[0]).replace(/\s+/g, "-"));
    }
  }

  for (const token of pathTokens) {
    if (queryTokens.has(token)) continue;
    if (COLOR_TOKENS.has(token)) colors.add(token);
    else if (MULTI_CHAR_SIZE_TOKENS.has(token)) sizes.add(token);
  }

  const pathSegments = pathname.split("/").filter(Boolean);
  const lastSegmentTokens = tokenizeNormalized(
    pathSegments[pathSegments.length - 1] ?? "",
  );
  const lastToken = lastSegmentTokens[lastSegmentTokens.length - 1];
  if (
    lastToken &&
    SINGLE_CHAR_SIZE_TOKENS.has(lastToken) &&
    !queryTokens.has(lastToken) &&
    lastSegmentTokens.length > 1
  ) {
    sizes.add(lastToken);
  }

  if (parsed) {
    for (const [rawKey, rawValue] of parsed.searchParams.entries()) {
      const key = normalizeQueryText(rawKey);
      if (!VARIANT_PARAM_KEYS.has(key)) continue;
      const val = normalizeQueryText(rawValue);
      variantQueryParams.add(`${key}=${val}`);
      for (const valueToken of tokenizeNormalized(val)) {
        if (queryTokens.has(valueToken)) continue;
        if (
          key.includes("cor") ||
          key.includes("color") ||
          COLOR_TOKENS.has(valueToken)
        ) {
          colors.add(valueToken);
        } else if (
          key.includes("tam") ||
          key.includes("size") ||
          MULTI_CHAR_SIZE_TOKENS.has(valueToken) ||
          SINGLE_CHAR_SIZE_TOKENS.has(valueToken)
        ) {
          sizes.add(valueToken);
        }
      }
    }
  }

  const hasVariantSignals =
    colors.size > 0 || sizes.size > 0 || variantQueryParams.size > 0;

  return {
    normalizedUrl,
    pageRole: inferPageRole(pathname, hasVariantSignals),
    variantAttributes: {
      colors: [...colors],
      sizes: [...sizes],
      queryParams: [...variantQueryParams],
    },
    hasVariantSignals,
  };
}
