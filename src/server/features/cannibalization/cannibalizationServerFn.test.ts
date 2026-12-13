import { beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import {
  getCannibalizationCaseDetail,
  getCannibalizationCaseImpact,
  getCannibalizationHistory,
  getCannibalizationReport,
  recordCannibalizationReview,
} from "@/serverFunctions/cannibalization";

const {
  getReport,
  getHistoryOverview,
  getCaseDetail,
  getCaseImpact,
  recordReview,
} = vi.hoisted(() => ({
  getReport: vi.fn(),
  getHistoryOverview: vi.fn(),
  getCaseDetail: vi.fn(),
  getCaseImpact: vi.fn(),
  recordReview: vi.fn(),
}));

vi.mock(
  "@/server/features/cannibalization/services/CannibalizationService",
  () => ({
    CannibalizationService: { getReport },
  }),
);
vi.mock(
  "@/server/features/cannibalization/services/CannibalizationHistoryService",
  () => ({
    CannibalizationHistoryService: {
      getHistoryOverview,
      getCaseDetail,
      recordReview,
    },
  }),
);
vi.mock(
  "@/server/features/cannibalization/services/CannibalizationImpactService",
  () => ({
    CannibalizationImpactService: {
      getCaseImpact,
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
                userId: string;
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
                userId: "user-1",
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

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const CASE_ID = "22222222-2222-4222-8222-222222222222";

describe("cannibalization server functions", () => {
  beforeEach(() => {
    getReport.mockResolvedValue({
      projectId: PROJECT_ID,
      lookbackDays: 90,
      items: [],
    });
    getHistoryOverview.mockResolvedValue({
      projectId: PROJECT_ID,
      totalCases: 0,
      cases: [],
    });
    getCaseDetail.mockResolvedValue({ id: CASE_ID, projectId: PROJECT_ID });
    getCaseImpact.mockResolvedValue({
      caseId: CASE_ID,
      projectId: PROJECT_ID,
    });
    recordReview.mockResolvedValue({ id: CASE_ID, projectId: PROJECT_ID });
  });

  it("validates Zod input and scopes getCannibalizationReport to project context", async () => {
    await getCannibalizationReport({
      data: {
        projectId: PROJECT_ID,
        device: "mobile",
        dateRange: "last_28_days",
        queryFilter: "  jaleco feminino  ",
        urlFilter: "  /categorias  ",
        severity: "high",
        caseStatus: "reopened",
      },
    });

    expect(getReport).toHaveBeenCalledWith({
      projectId: PROJECT_ID,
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
      caseStatus: "reopened",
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

  it("scopes history and case detail queries to authenticated projectId", async () => {
    await getCannibalizationHistory({
      data: {
        projectId: PROJECT_ID,
        status: "in_progress",
        queryFilter: " jaleco ",
      },
    });
    expect(getHistoryOverview).toHaveBeenCalledWith({
      projectId: PROJECT_ID,
      configId: undefined,
      status: "in_progress",
      classification: undefined,
      queryFilter: "jaleco",
      urlFilter: undefined,
      limit: 100,
    });

    await getCannibalizationCaseDetail({
      data: { projectId: PROJECT_ID, caseId: CASE_ID },
    });
    expect(getCaseDetail).toHaveBeenCalledWith({
      projectId: PROJECT_ID,
      caseId: CASE_ID,
    });

    await getCannibalizationCaseImpact({
      data: { projectId: PROJECT_ID, caseId: CASE_ID },
    });
    expect(getCaseImpact).toHaveBeenCalledWith({
      projectId: PROJECT_ID,
      caseId: CASE_ID,
      reviewId: undefined,
    });
  });

  it("validates review payload and forwards userId + projectId to recordReview", async () => {
    await recordCannibalizationReview({
      data: {
        projectId: PROJECT_ID,
        caseId: CASE_ID,
        responsible: "  Ana (SEO)  ",
        primaryUrl: "https://jaleca.com.br/categorias/jalecos-femininos",
        suggestedAction: "  Aplicar 301 da coleção para categoria  ",
        interventionType: "redirect_301",
        humanDecision: "apply_intervention",
        notes: "Aprovado sem alterar site automaticamente",
      },
    });

    expect(recordReview).toHaveBeenCalledWith({
      projectId: PROJECT_ID,
      caseId: CASE_ID,
      reviewerUserId: "user-1",
      responsible: "Ana (SEO)",
      primaryUrl: "https://jaleca.com.br/categorias/jalecos-femininos",
      suggestedAction: "Aplicar 301 da coleção para categoria",
      interventionType: "redirect_301",
      humanDecision: "apply_intervention",
      nextStatus: undefined,
      notes: "Aprovado sem alterar site automaticamente",
      reviewedAt: undefined,
    });

    await expect(
      recordCannibalizationReview({
        data: {
          projectId: PROJECT_ID,
          caseId: CASE_ID,
          responsible: "Ana",
          primaryUrl: "not-a-url",
          suggestedAction: "Ação",
          humanDecision: "apply_intervention",
        },
      }),
    ).rejects.toThrow();
  });
});
