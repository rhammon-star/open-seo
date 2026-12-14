import { ReportRepository } from "@/server/features/reports/repositories/ReportRepository";
import { ReportService } from "@/server/features/reports/services/ReportService";
import { AiVisibilityRepository } from "../repositories/AiVisibilityRepository";
import { AppError } from "@/server/lib/errors";
import type { AiReportInput } from "@/types/schemas/ai-visibility";
import { loadAiOpportunities } from "./aiVisibilityOpportunities";
import { renderAiVisibilityReport } from "./aiVisibilityReportHtml";
import { loadAiShare } from "./aiVisibilityShare";

/**
 * Saves an AI visibility report built only from answers already collected: it
 * never starts a run or calls an engine. One report per project, period and
 * day: generating again the same day updates it, so a retry never duplicates.
 */
export async function generateAiVisibilityReport(
  input: AiReportInput & {
    organizationId: string;
    userId: string;
    createdBy?: string;
  },
) {
  const generatedAt = new Date().toISOString();
  const title = `Visibilidade em IA · ${input.days} dias · ${generatedAt.slice(0, 10)}`;
  const [share, opportunities] = await Promise.all([
    loadAiShare({
      projectId: input.projectId,
      days: input.days,
      groupBy: "engine",
    }),
    loadAiOpportunities({ projectId: input.projectId, days: input.days }),
  ]);
  if (!share.total.answers && !share.total.failed)
    throw new AppError(
      "VALIDATION_ERROR",
      `Não há respostas salvas nos últimos ${input.days} dias para gerar o relatório.`,
    );
  const own = share.total.brands.find((brand) => brand.own);
  const existing = await ReportRepository.findReportByTitle(
    input.projectId,
    title,
  );
  return ReportService.saveReport({
    projectId: input.projectId,
    organizationId: input.organizationId,
    reportId: existing?.id,
    title,
    summary: `Visibilidade em IA de ${input.days} dias a partir de ${share.total.answers} respostas salvas: presença da marca ${own?.presenceRate ?? "—"}%, ${opportunities.rows.length} prompts com citação só de concorrentes.`,
    html: renderAiVisibilityReport({
      title,
      generatedAt,
      share,
      opportunities,
    }),
    skill: "ai-visibility",
    createdBy: input.createdBy ?? "OpenSEO app",
    createdByUserId: input.userId,
  });
}

/**
 * Refreshes the project's 28-day report when a run ends, from saved answers
 * only. A run with no completed answer leaves the reports untouched. There is
 * no user in the workflow, and reports.created_by_user_id has no FK.
 */
export async function generateAiRunReport(
  runId: string,
  organizationId: string,
) {
  const run = await AiVisibilityRepository.getRunInternal(runId);
  if (!run) return null;
  const statuses = await AiVisibilityRepository.getObservationStatuses([runId]);
  if (!statuses.some((row) => row.status === "completed")) return null;
  return generateAiVisibilityReport({
    projectId: run.projectId,
    days: 28,
    organizationId,
    userId: "system",
    createdBy: "OpenSEO (automático)",
  });
}
