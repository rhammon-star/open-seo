import { describe, expect, it } from "vitest";
import {
  buildInternalLinkSuggestions,
  type GraphPage,
} from "@/server/features/internalLinks/services/internalLinksModel";

const page = (
  id: string,
  path: string,
  title: string,
  over: Partial<GraphPage> = {},
): GraphPage => ({
  id,
  url: `https://jaleca.com.br${path}`,
  title,
  metaDescription: null,
  statusCode: 200,
  redirectUrl: null,
  canonicalUrl: null,
  isIndexable: true,
  fetchClass: "ok",
  ...over,
});

describe("buildInternalLinkSuggestions", () => {
  it("suggests only new links from indexable related pages to the best destination", () => {
    const { suggestions, unmatchedTerms } = buildInternalLinkSuggestions({
      terms: ["jaleco feminino", "avental de couro"],
      pages: [
        page("dest", "/jaleco-feminino", "Jaleco Feminino"),
        page("new", "/blog/como-escolher-jaleco", "Como escolher jaleco"),
        page("linked", "/blog/jaleco-medico", "Jaleco médico"),
        page("noindex", "/jaleco-promo", "Jaleco promo", {
          isIndexable: false,
        }),
        page("redirect", "/jaleco-antigo", "Jaleco antigo", {
          statusCode: 301,
          redirectUrl: "https://jaleca.com.br/jaleco-feminino",
        }),
      ],
      links: [
        {
          sourcePageId: "linked",
          targetUrl: "https://jaleca.com.br/jaleco-feminino/",
        },
      ],
    });
    expect(
      suggestions.map((s) => [s.sourceUrl, s.targetUrl, s.anchor]),
    ).toEqual([
      [
        "https://jaleca.com.br/blog/como-escolher-jaleco",
        "https://jaleca.com.br/jaleco-feminino",
        "jaleco feminino",
      ],
    ]);
    expect(unmatchedTerms).toEqual(["avental de couro"]);
  });
});
