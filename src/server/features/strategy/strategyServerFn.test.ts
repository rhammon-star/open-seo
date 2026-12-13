import { beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import {
  applyStrategySuggestions,
  deleteStrategyGroup,
  getStrategyPlan,
  saveStrategyGroup,
} from "@/serverFunctions/strategy";

const { getPlan, saveGroup, applySuggestions, deleteGroup, moveKeyword } =
  vi.hoisted(() => ({
    getPlan: vi.fn(),
    saveGroup: vi.fn(),
    applySuggestions: vi.fn(),
    deleteGroup: vi.fn(),
    moveKeyword: vi.fn(),
  }));

vi.mock("@/server/features/strategy/services/StrategyService", () => ({
  StrategyService: {
    getPlan,
    saveGroup,
    applySuggestions,
    deleteGroup,
    moveKeyword,
  },
}));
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
                  name: string;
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
                projectId: "proj-auth-1",
                project: {
                  name: "Jaleca",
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

describe("strategy server functions", () => {
  beforeEach(() => {
    getPlan.mockResolvedValue({ groups: [] });
    saveGroup.mockResolvedValue({ groupId: "g-1" });
    applySuggestions.mockResolvedValue({ createdCount: 1, groupIds: ["g-1"] });
    deleteGroup.mockResolvedValue({ deleted: true });
  });

  it("forwards authenticated context.projectId instead of trusting body projectId", async () => {
    await getStrategyPlan({ data: { projectId: "spoofed-project" } });
    expect(getPlan.mock.calls[0]?.[0]).toMatchObject({
      projectId: "proj-auth-1",
      organizationId: "org-1",
    });

    await saveStrategyGroup({
      data: {
        projectId: "spoofed-project",
        name: "Jaleco feminino",
        intent: "commercial",
        pageType: "category",
        targetType: "proposed",
        targetUrl: "/categorias/jaleco-feminino",
        status: "planned",
        keywordIds: ["kw-1"],
        groupingBasis: "manual",
      },
    });
    expect(saveGroup.mock.calls[0]?.[0]).toMatchObject({
      projectId: "proj-auth-1",
    });

    await deleteStrategyGroup({
      data: { projectId: "spoofed-project", groupId: "g-1" },
    });
    expect(deleteGroup.mock.calls[0]?.[0]).toMatchObject({
      projectId: "proj-auth-1",
    });
  });

  it("rejects existing/proposed target without targetUrl via Zod", async () => {
    await expect(
      saveStrategyGroup({
        data: {
          projectId: "proj-auth-1",
          name: "Grupo sem URL",
          intent: "commercial",
          pageType: "category",
          targetType: "existing",
          targetUrl: "",
          status: "planned",
          keywordIds: ["kw-1"],
          groupingBasis: "manual",
        },
      }),
    ).rejects.toThrow();

    await expect(
      applyStrategySuggestions({
        data: { projectId: "proj-auth-1", groups: [] },
      }),
    ).rejects.toThrow();
  });
});
