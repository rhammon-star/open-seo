import { beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { getCannibalizationReport } from "@/serverFunctions/cannibalization";

const { getReport } = vi.hoisted(() => ({ getReport: vi.fn() }));

vi.mock(
  "@/server/features/cannibalization/services/CannibalizationService",
  () => ({
    CannibalizationService: { getReport },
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

describe("getCannibalizationReport server function", () => {
  beforeEach(() => {
    getReport.mockResolvedValue({
      projectId: "11111111-1111-4111-8111-111111111111",
      lookbackDays: 90,
      items: [],
    });
  });

  it("validates Zod input and scopes execution to authenticated project context", async () => {
    await getCannibalizationReport({
      data: {
        projectId: "11111111-1111-4111-8111-111111111111",
        device: "mobile",
        dateRange: "last_28_days",
        queryFilter: "  jaleco feminino  ",
        urlFilter: "  /categorias  ",
        severity: "high",
      },
    });

    expect(getReport).toHaveBeenCalledWith({
      projectId: "11111111-1111-4111-8111-111111111111",
      projectMarket: {
        domain: "jaleca.com.br",
        locationCode: 2076,
        languageCode: "pt",
      },
      configId: undefined,
      device: "mobile",
      dateRange: "last_28_days",
      queryFilter: "jaleco feminino",
      urlFilter: "/categorias",
      classification: undefined,
      severity: "high",
      limit: 100,
    });
  });

  it("rejects non-UUID projectId via Zod", async () => {
    await expect(
      getCannibalizationReport({
        data: { projectId: "not-a-uuid" },
      }),
    ).rejects.toThrow();
  });
});
