import { describe, expect, it } from "vitest";
import { buildBacklinkGapExport } from "@/client/features/backlinkGap/export";
import { buildCsv } from "@/client/lib/csv";

describe("buildBacklinkGapExport", () => {
  it("inclui cobertura, links, risco e sinais de 029 no CSV", () => {
    const { headers, rows } = buildBacklinkGapExport([
      {
        domain: "cassino-links.net",
        rivals: [
          { target: "rival1.com", backlinks: 3 },
          { target: "rival2.com", backlinks: 2 },
        ],
        coverage: 2,
        totalBacklinks: 5,
        spamScore: 78,
        risk: "high",
        riskReasons: ["high_spam_score", "suspicious_term"],
      },
    ]);

    const csv = buildCsv(headers, rows);
    expect(csv).toContain(
      '"Domínio","Rivais que linkam","Cobertura","Links","Spam score","Risco","Sinais de risco"',
    );
    expect(csv).toContain('"cassino-links.net"');
    expect(csv).toContain('"rival1.com (3), rival2.com (2)"');
    expect(csv).toContain('"Alto"');
    expect(csv).toContain('"Spam score alto, Termo suspeito no domínio"');
  });
});
