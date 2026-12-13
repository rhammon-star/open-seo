import { beforeEach, describe, expect, it, vi } from "vitest";

const { profileReferringDomainsPageMock } = vi.hoisted(() => ({
  profileReferringDomainsPageMock: vi.fn(),
}));

vi.mock("@/server/features/backlinks/services/BacklinksService", () => ({
  BacklinksService: {
    profileReferringDomainsPage: profileReferringDomainsPageMock,
  },
}));

import { BacklinkGapService } from "@/server/features/backlinkGap/services/BacklinkGapService";
import { backlinkGapInputSchema } from "@/types/schemas/backlinkGap";

const billingCustomer = {
  organizationId: "org_1",
  userId: "user_1",
  userEmail: "time@jaleca.com",
};

function makeDomainsPage(
  rows: Array<{
    domain: string | null;
    backlinks: number | null;
    spamScore: number | null;
  }>,
  totalCount = rows.length,
) {
  return {
    rows: rows.map((row) => ({
      ...row,
      referringPages: row.backlinks,
      rank: 50,
      firstSeen: "2026-01-01",
      brokenBacklinks: 0,
      brokenPages: 0,
    })),
    totalCount,
    page: 1,
    pageSize: 200,
    hasMore: false,
  };
}

beforeEach(() => {
  profileReferringDomainsPageMock.mockResolvedValue(makeDomainsPage([]));
});

describe("BacklinkGapService.analyze", () => {
  it("compara projeto e rivais com hideSpam desativado e resume sinais de risco de 029", async () => {
    profileReferringDomainsPageMock.mockImplementation(
      async (input: { target: string }) => {
        if (input.target === "jaleca.com") {
          return makeDomainsPage([
            { domain: "www.parceiro.com", backlinks: 4, spamScore: 5 },
          ]);
        }
        if (input.target === "rival1.com") {
          return makeDomainsPage([
            { domain: "parceiro.com", backlinks: 2, spamScore: 5 },
            { domain: "portal-saude.com.br", backlinks: 6, spamScore: 12 },
            { domain: "cassino-links.net", backlinks: 3, spamScore: 75 },
          ]);
        }
        return makeDomainsPage([
          {
            domain: "https://www.portal-saude.com.br/",
            backlinks: 4,
            spamScore: 15,
          },
          { domain: "diretorio.org", backlinks: 2, spamScore: null },
        ]);
      },
    );

    const result = await BacklinkGapService.analyze(
      {
        own: { target: "jaleca.com", scope: "subdomains" },
        rivals: [{ target: "rival1.com" }, { target: "rival2.com" }],
      },
      billingCustomer,
    );

    expect(profileReferringDomainsPageMock).toHaveBeenCalledTimes(3);
    for (const call of profileReferringDomainsPageMock.mock.calls) {
      expect(call[2]).toEqual({ hideSpam: false });
    }
    expect(result.items.map((item) => item.domain)).toEqual([
      "portal-saude.com.br",
      "cassino-links.net",
      "diretorio.org",
    ]);
    expect(result.items[0]).toMatchObject({
      coverage: 2,
      totalBacklinks: 10,
      risk: "low",
    });
    expect(result.items[1]).toMatchObject({
      coverage: 1,
      risk: "high",
      riskReasons: ["high_spam_score", "suspicious_term"],
    });
    expect(result.riskSummary).toEqual({
      levelCounts: { high: 1, moderate: 0, low: 1, unknown: 1 },
      healthPercent: 50,
      flaggedCount: 1,
    });
  });

  it("rejeita subpasta antes de disparar chamadas pagas", async () => {
    await expect(
      BacklinkGapService.analyze(
        {
          own: { target: "jaleca.com/uniformes", scope: "subfolder" },
          rivals: [{ target: "rival1.com" }, { target: "rival2.com" }],
        },
        billingCustomer,
      ),
    ).rejects.toThrow("subpasta");

    expect(profileReferringDomainsPageMock).not.toHaveBeenCalled();
  });

  it("rejeita rivais duplicados ou iguais ao projeto antes de chamar o DataForSEO", async () => {
    await expect(
      BacklinkGapService.analyze(
        {
          own: { target: "jaleca.com", scope: "subdomains" },
          rivals: [
            { target: "www.jaleca.com" },
            { target: "rival1.com" },
            { target: "https://www.rival1.com/" },
          ],
        },
        billingCustomer,
      ),
    ).rejects.toThrow("rivais distintos");

    expect(profileReferringDomainsPageMock).not.toHaveBeenCalled();
  });

  it("exige projectId e pelo menos dois rivais no schema Zod", () => {
    expect(
      backlinkGapInputSchema.safeParse({
        projectId: "proj_1",
        own: { target: "jaleca.com" },
        rivals: [{ target: "rival1.com" }],
      }).success,
    ).toBe(false);
    expect(
      backlinkGapInputSchema.safeParse({
        projectId: "",
        own: { target: "jaleca.com" },
        rivals: [{ target: "rival1.com" }, { target: "rival2.com" }],
      }).success,
    ).toBe(false);
  });
});
