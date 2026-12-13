import { createServerFn } from "@tanstack/react-start";
import { SeoHistoryService } from "@/server/features/seoHistory/services/SeoHistoryService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { seoHistoryInputSchema } from "@/types/schemas/seoHistory";

/**
 * Histórico unificado por URL e termo: séries do GSC, posições coletadas e
 * auditorias, com cobertura, lacunas e fonte. Dados de primeira mão, sem custo.
 */
export const getSeoHistory = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(seoHistoryInputSchema)
  .handler(async ({ data, context }) =>
    SeoHistoryService.getHistory({ ...data, projectId: context.projectId }),
  );
