import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { getPublicOrigin } from "@/server/mcp/public-origin";
import { AiVisibilityService } from "@/server/features/ai-visibility/services/AiVisibilityService";
import { AppError } from "@/server/lib/errors";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { generateAiPromptsSchema } from "@/types/schemas/aiPromptSuggestions";
import { researchAiPromptsSchema } from "@/types/schemas/aiPromptResearch";
import {
  aiProjectSchema,
  saveAiTrackerSchema,
  estimateAiCostSchema,
  setAiScheduleSchema,
  runAiCheckSchema,
  getAiRunSchema,
  aiPageResultsSchema,
  aiSourcesSchema,
  aiAnswerSchema,
  aiExportSchema,
  aiTrendSchema,
  aiShareSchema,
  aiOpportunitiesSchema,
  aiPlanOpportunitySchema,
  aiReportSchema,
} from "@/types/schemas/ai-visibility";

export const generateAiVisibilityPrompts = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(generateAiPromptsSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.generatePrompts(
      { ...data, projectId: context.projectId },
      context,
    ),
  );

export const researchAiVisibilityPrompts = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(researchAiPromptsSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.researchPrompts(
      { ...data, projectId: context.projectId },
      context,
    ),
  );

export const getAiResearchSetup = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiProjectSchema)
  .handler(({ context }) =>
    AiVisibilityService.getResearchSetup({ projectId: context.projectId }),
  );

export const startAiResearchSetup = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiProjectSchema)
  .handler(({ context }) =>
    AiVisibilityService.startResearchSetup(
      { projectId: context.projectId },
      context,
      { runSeededTracking: true },
    ),
  );

export const listAiResearchKeywords = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiProjectSchema)
  .handler(({ context }) =>
    AiVisibilityService.listResearchKeywords({ projectId: context.projectId }),
  );

export const getAiVisibilityTracker = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiProjectSchema)
  .handler(({ context }) =>
    AiVisibilityService.getTracker({ projectId: context.projectId }),
  );

export const saveAiVisibilityTracker = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(saveAiTrackerSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.saveTracker({ ...data, projectId: context.projectId }),
  );

export const estimateAiVisibilityCost = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(estimateAiCostSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.estimateCost({ ...data, projectId: context.projectId }),
  );

export const setAiVisibilitySchedule = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(setAiScheduleSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.setSchedule(
      { ...data, projectId: context.projectId },
      context,
    ),
  );

export const runAiVisibilityCheck = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(runAiCheckSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.runCheck(
      { ...data, projectId: context.projectId },
      context,
    ),
  );

export const getAiVisibilityRun = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAiRunSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.getRun({ ...data, projectId: context.projectId }),
  );

export const getAiVisibilityResults = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiPageResultsSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.getPageResults({
      ...data,
      projectId: context.projectId,
    }),
  );

export const getAiVisibilitySources = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiSourcesSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.getSources({ ...data, projectId: context.projectId }),
  );

export const getAiVisibilityTrend = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiTrendSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.getTrend({ ...data, projectId: context.projectId }),
  );

export const getAiVisibilityShare = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiShareSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.getShare({ ...data, projectId: context.projectId }),
  );

export const getAiVisibilityOpportunities = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiOpportunitiesSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.getOpportunities({
      ...data,
      projectId: context.projectId,
    }),
  );

export const planAiVisibilityOpportunity = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiPlanOpportunitySchema)
  .handler(({ data, context }) =>
    AiVisibilityService.planOpportunity({
      ...data,
      projectId: context.projectId,
    }),
  );

export const getAiVisibilityAnswer = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiAnswerSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.getAnswer({ ...data, projectId: context.projectId }),
  );

export const exportAiVisibilityData = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiExportSchema)
  .handler(({ data, context }) =>
    AiVisibilityService.exportData(
      { ...data, projectId: context.projectId },
      getPublicOrigin(getRequest()),
    ),
  );

/** Saves a report from answers already collected; never queries an engine. */
export const generateAiVisibilityReport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiReportSchema)
  .handler(async ({ data, context }) => {
    try {
      const saved = await AiVisibilityService.generateReport({
        ...data,
        projectId: context.projectId,
        organizationId: context.organizationId,
        userId: context.userId,
      });
      return { ok: true as const, ...saved };
    } catch (error) {
      // A refusal (no saved answers, a report cap) is the answer the button
      // shows; thrown errors reach the client stripped to their code.
      if (error instanceof AppError && error.code === "VALIDATION_ERROR")
        return { ok: false as const, message: error.message };
      throw error;
    }
  });
