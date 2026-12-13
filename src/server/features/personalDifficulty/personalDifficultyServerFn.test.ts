import { beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import {
  comparePersonalDifficulty,
  getPersonalDifficulty,
} from "@/serverFunctions/personalDifficulty";

const { estimateForKeyword, compareDomainsForKeyword } = vi.hoisted(() => ({
  estimateForKeyword: vi.fn(),
  compareDomainsForKeyword: vi.fn(),
}));

vi.mock(
  "@/server/features/personalDifficulty/services/PersonalDifficultyService",
  () => ({
    PersonalDifficultyService: {
      estimateForKeyword,
      compareDomainsForKeyword,
    },
  }),
);
vi.mock("@/serverFunctions/middleware", () => ({ requireProjectContext: [] }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: z.ZodType) => ({
        handler:
          (
            handler: (input: {
              data: unknown;
              context: {
                organizationId: string;
                projectId: string;
                project: {
                  domain: string | null;
                  locationCode: number;
                  languageCode: string;
                };
              };
            }) => unknown,
          ) =>
          async ({ data }: { data: unknown }) =>
            handler({
              data: schema.parse(data),
              context: {
                organizationId: "org-1",
                projectId: "11111111-1111-4111-8111-111111111111",
                project: {
                  domain: "jaleca.com.br",
                  locationCode: 2076,
                  languageCode: "pt",
                },
              },
            }),
      }),
    }),
  }),
}));

describe("personalDifficulty server functions", () => {
  beforeEach(() => {
    estimateForKeyword.mockResolvedValue({ available: false });
    compareDomainsForKeyword.mockResolvedValue({ delta: null });
  });

  it("validates Zod inputs and forwards authenticated project scope", async () => {
    await getPersonalDifficulty({
      data: {
        projectId: "11111111-1111-4111-8111-111111111111",
        keyword: "  jaleco feminino  ",
        generalKd: 45,
      },
    });

    const estimateArg: unknown = estimateForKeyword.mock.calls[0]?.[0];
    expect(estimateArg).toMatchObject({
      keyword: "jaleco feminino",
      generalKd: 45,
      context: {
        organizationId: "org-1",
        projectId: "11111111-1111-4111-8111-111111111111",
      },
    });

    await comparePersonalDifficulty({
      data: {
        projectId: "11111111-1111-4111-8111-111111111111",
        keyword: "jaleco feminino",
        comparisonDomain: "concorrente.com.br",
      },
    });

    const compareArg: unknown = compareDomainsForKeyword.mock.calls[0]?.[0];
    expect(compareArg).toMatchObject({
      keyword: "jaleco feminino",
      comparisonDomain: "concorrente.com.br",
    });
  });

  it("rejects non-UUID projectId via Zod", async () => {
    await expect(
      getPersonalDifficulty({
        data: {
          projectId: "bad-id",
          keyword: "jaleco feminino",
        },
      }),
    ).rejects.toThrow();
  });
});
