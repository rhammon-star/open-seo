import { MAX_SOURCES_PER_TERM } from "@/shared/internalLinks";
import type { InternalLinkSuggestion } from "@/types/schemas/internalLinks";

export type GraphPage = {
  id: string;
  url: string;
  title: string | null;
  metaDescription: string | null;
  statusCode: number | null;
  redirectUrl: string | null;
  canonicalUrl: string | null;
  isIndexable: boolean;
  fetchClass: string;
};

type GraphLink = { sourcePageId: string; targetUrl: string };

const STOPWORDS = new Set([
  "a",
  "o",
  "as",
  "os",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "para",
  "por",
  "com",
  "um",
  "uma",
  "the",
  "and",
  "of",
  "for",
  "to",
  "in",
]);

function tokens(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

/** Compare URLs ignoring fragment and trailing slash. */
function urlKey(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    const path = u.pathname.replace(/\/+$/, "") || "/";
    return `${u.origin}${path}${u.search}`;
  } catch {
    return url;
  }
}

/** A live, final, indexable URL: the only kind worth linking to or from. */
function isLinkable(page: GraphPage): boolean {
  if (page.fetchClass !== "ok") return false;
  if (page.statusCode === null || page.statusCode < 200) return false;
  if (page.statusCode >= 300 || page.redirectUrl) return false;
  if (!page.isIndexable) return false;
  return !page.canonicalUrl || urlKey(page.canonicalUrl) === urlKey(page.url);
}

function matched(termTokens: string[], text: string | null): string[] {
  const have = new Set(tokens(text));
  return termTokens.filter((t) => have.has(t));
}

function urlText(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

/**
 * For each term: pick the crawled page that best covers it as destination,
 * then suggest other pages on related subjects that do not link to it yet.
 * Excludes self-links, existing links, redirects and non-indexable pages.
 */
export function buildInternalLinkSuggestions(input: {
  terms: string[];
  pages: GraphPage[];
  links: GraphLink[];
}): { suggestions: InternalLinkSuggestion[]; unmatchedTerms: string[] } {
  const linkable = input.pages.filter(isLinkable);
  const outgoing = new Map<string, Set<string>>();
  for (const link of input.links) {
    const set = outgoing.get(link.sourcePageId) ?? new Set<string>();
    set.add(urlKey(link.targetUrl));
    outgoing.set(link.sourcePageId, set);
  }
  // Redirect sources pointing at the destination count as an existing link.
  const redirectsTo = new Map<string, string[]>();
  for (const page of input.pages) {
    if (!page.redirectUrl) continue;
    const key = urlKey(page.redirectUrl);
    redirectsTo.set(key, [...(redirectsTo.get(key) ?? []), urlKey(page.url)]);
  }

  const suggestions: InternalLinkSuggestion[] = [];
  const unmatchedTerms: string[] = [];
  for (const term of input.terms) {
    const termTokens = [...new Set(tokens(term))];
    if (termTokens.length === 0) {
      unmatchedTerms.push(term);
      continue;
    }

    let best: { page: GraphPage; score: number; hits: string[] } | null = null;
    for (const page of linkable) {
      const inTitle = matched(termTokens, page.title);
      const inUrl = matched(termTokens, urlText(page.url));
      const score = inTitle.length * 2 + inUrl.length;
      const covered = new Set([...inTitle, ...inUrl]).size;
      if (covered < Math.ceil(termTokens.length / 2)) continue;
      if (!best || score > best.score) {
        best = { page, score, hits: [...new Set([...inTitle, ...inUrl])] };
      }
    }
    if (!best) {
      unmatchedTerms.push(term);
      continue;
    }
    const target = best.page;
    const targetKey = urlKey(target.url);
    const aliases = new Set([targetKey, ...(redirectsTo.get(targetKey) ?? [])]);

    const related = linkable
      .filter((page) => page.id !== target.id)
      .filter((page) => {
        const out = outgoing.get(page.id);
        return !out || ![...aliases].some((alias) => out.has(alias));
      })
      .map((page) => {
        const hits = [
          ...new Set([
            ...matched(termTokens, page.title),
            ...matched(termTokens, page.metaDescription),
          ]),
        ];
        return { page, hits };
      })
      .filter((c) => c.hits.length > 0);
    related.sort((a, b) => b.hits.length - a.hits.length);
    const candidates = related.slice(0, MAX_SOURCES_PER_TERM);

    for (const { page, hits } of candidates) {
      suggestions.push({
        term,
        sourceUrl: page.url,
        sourceTitle: page.title,
        targetUrl: target.url,
        targetTitle: target.title,
        anchor: term,
        justification:
          `Destino cobre "${best.hits.join(", ")}" no title/URL e é indexável; ` +
          `a origem trata de "${hits.join(", ")}" (title/meta description) ` +
          `e ainda não linka para o destino.`,
      });
    }
  }
  return { suggestions, unmatchedTerms };
}
