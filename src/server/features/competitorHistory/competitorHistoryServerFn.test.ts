import { describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import {
  captureCompetitorSeries,
  getCompetitorSeriesChanges,
  getCompetitorSeriesOverview,
} from "@/serverFunctions/competitorHistory";

const { capture, getChanges, getOverview } = vi.hoisted(() => ({
  capture: vi.fn(),
  getChanges: vi.fn(),
  getOverview: vi.fn(),
}));

vi.mock("@/server/features/competitorHistory/CompetitorHistoryService", () => ({
  CompetitorHistoryService: { capture, getChanges, getOverview },
}));
vi.mock("@/serverFunctions/middleware", () => ({ requireProjectContext: [] }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: z.ZodType) => ({
        handler:
          (handler: (input: { data: unknown; context: unknown }) => unknown) =>
          async ({ data }: { data: unknown }) =>
            handler({
              data: schema.parse(data),
              context: {
                userId: "user-session",
                userEmail: "ana@jaleca.com.br",
                organizationId: "org-session",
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

const AUTHORIZED_PROJECT = "11111111-1111-4111-8111-111111111111";
const OTHER_PROJECT = "22222222-2222-4222-8222-222222222222";

describe("competitorHistory server functions", () => {
  it("uses the authorized project context and strips unknown paid-fetch flags", async () => {
    await captureCompetitorSeries({
      data: {
        projectId: OTHER_PROJECT,
        device: "mobile",
        // @ts-expect-error -- paid DataForSEO fetch must not be accepted here
        allowDataforseoFetch: true,
      },
    });

    expect(capture).toHaveBeenCalledWith({
      context: {
        userId: "user-session",
        userEmail: "ana@jaleca.com.br",
        organizationId: "org-session",
        projectId: AUTHORIZED_PROJECT,
        project: {
          domain: "jaleca.com.br",
          locationCode: 2076,
          languageCode: "pt",
        },
      },
      targetDomain: undefined,
      competitorDomains: undefined,
      locationCode: undefined,
      languageCode: undefined,
      device: "mobile",
      capturedDate: undefined,
      includeTrackerHistory: true,
      limit: 500,
    });
  });

  it("rejects impossible calendar dates and inverted date ranges", async () => {
    await expect(
      getCompetitorSeriesChanges({
        data: {
          projectId: AUTHORIZED_PROJECT,
          fromDate: "2026-02-31",
          toDate: "2026-03-01",
        },
      }),
    ).rejects.toThrow();

    await expect(
      getCompetitorSeriesChanges({
        data: {
          projectId: AUTHORIZED_PROJECT,
          fromDate: "2026-12-10",
          toDate: "2026-12-01",
        },
      }),
    ).rejects.toThrow();
  });

  it("loads overview and forwards tagId filter using authorized project context", async () => {
    const tagId = "33333333-3333-4333-8333-333333333333";

    await getCompetitorSeriesOverview({
      data: { projectId: OTHER_PROJECT, device: "desktop" },
    });
    expect(getOverview).toHaveBeenCalledWith({
      projectId: AUTHORIZED_PROJECT,
      projectDefaults: {
        domain: "jaleca.com.br",
        locationCode: 2076,
        languageCode: "pt",
      },
      locationCode: undefined,
      languageCode: undefined,
      device: "desktop",
    });

    await getCompetitorSeriesChanges({
      data: {
        projectId: OTHER_PROJECT,
        fromDate: "2026-12-01",
        toDate: "2026-12-08",
        tagId,
      },
    });
    expect(getChanges).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: AUTHORIZED_PROJECT,
        tagId,
      }),
    );
  });
});
