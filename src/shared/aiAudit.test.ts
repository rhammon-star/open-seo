import { describe, expect, it } from "vitest";
import { analyzePagesForAi } from "@/shared/aiAudit";

const page = {
  url: "https://x.com/a",
  statusCode: 200,
  fetchClass: "ok",
  isIndexable: true,
  robotsMeta: null,
  xRobotsTag: null,
  canonicalUrl: null,
  wordCount: 500,
  hasStructuredData: true,
};

describe("analyzePagesForAi indexability", () => {
  it("does not call an unread page noindex", () => {
    for (const fetchClass of ["blocked", "rate_limited"]) {
      const findings = analyzePagesForAi([
        { ...page, fetchClass, isIndexable: false },
      ]);
      expect(findings.map((f) => f.check)).toEqual(["status"]);
      expect(findings[0].verdict).toBe("falha");
    }
  });

  it("keeps a real noindex as intentional block with the directive", () => {
    const findings = analyzePagesForAi([
      { ...page, isIndexable: false, robotsMeta: "noindex, follow" },
    ]);
    expect(findings).toMatchObject([
      {
        check: "indexabilidade",
        verdict: "bloqueio_intencional",
        rule: "Diretiva: noindex, follow",
      },
    ]);
  });
});
