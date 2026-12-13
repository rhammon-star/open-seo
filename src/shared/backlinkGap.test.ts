import { describe, expect, it } from "vitest";
import {
  buildBacklinkGap,
  normalizeGapDomain,
  parseRivalTargets,
} from "@/shared/backlinkGap";

describe("normalizeGapDomain", () => {
  it("normaliza caixa, esquema, www, porta e caminho", () => {
    expect(
      normalizeGapDomain("  HTTPS://WWW.Blog.Com:443/artigo?x=1#top  "),
    ).toBe("blog.com");
    expect(normalizeGapDomain("   ")).toBeNull();
  });
});

describe("parseRivalTargets", () => {
  it("deduplica variantes do mesmo domínio e exclui o próprio alvo", () => {
    expect(
      parseRivalTargets(
        "jaleca.com, https://www.jaleca.com/\nrival1.com; WWW.Rival1.com rival2.com",
        "jaleca.com",
      ),
    ).toEqual(["rival1.com", "rival2.com"]);
  });
});

describe("buildBacklinkGap", () => {
  it("lista só fontes dos rivais ausentes no próprio, deduplicando www e caixa", () => {
    const items = buildBacklinkGap({
      own: {
        target: "jaleca.com",
        rows: [{ domain: "WWW.Comum.com", backlinks: 1, spamScore: 0 }],
      },
      rivals: [
        {
          target: "a.com",
          rows: [
            { domain: "comum.com", backlinks: 2, spamScore: 1 },
            { domain: "blog.com", backlinks: 3, spamScore: null },
            { domain: "www.blog.com", backlinks: 9, spamScore: null },
            { domain: "ruim.net", backlinks: 1, spamScore: 80 },
          ],
        },
        {
          target: "b.com",
          rows: [{ domain: "Blog.com", backlinks: 4, spamScore: 10 }],
        },
      ],
    });
    expect(items.map((item) => item.domain)).toEqual(["blog.com", "ruim.net"]);
    expect(items[0]).toMatchObject({
      coverage: 2,
      totalBacklinks: 7,
      risk: "low",
      riskReasons: [],
    });
    expect(items[1]).toMatchObject({
      risk: "high",
      riskReasons: ["high_spam_score"],
    });
  });

  it("incorpora termos suspeitos de 029 e preserva o pior score entre linhas duplicadas do rival", () => {
    const items = buildBacklinkGap({
      own: { target: "jaleca.com", rows: [] },
      rivals: [
        {
          target: "a.com",
          rows: [
            { domain: "melhores-casino.net", backlinks: 2, spamScore: null },
            { domain: "parceiro.org", backlinks: 1, spamScore: null },
            { domain: "www.parceiro.org", backlinks: 5, spamScore: 72 },
          ],
        },
      ],
    });

    expect(items.find((i) => i.domain === "melhores-casino.net")).toMatchObject(
      {
        risk: "unknown",
        spamScore: null,
        riskReasons: ["suspicious_term"],
      },
    );
    expect(items.find((i) => i.domain === "parceiro.org")).toMatchObject({
      totalBacklinks: 1,
      spamScore: 72,
      risk: "high",
      riskReasons: ["high_spam_score"],
    });
  });
});
