import { AppError } from "@/server/lib/errors";
import { OnPageRepository } from "@/server/features/onPage/repositories/OnPageRepository";
import { buildRecommendations } from "@/server/features/onPage/services/onPageModel";
import { PersonalDifficultyRepository } from "@/server/features/personalDifficulty/repositories/PersonalDifficultyRepository";
import type { OnPageAnalysis, OnPageInput } from "@/types/schemas/onPage";

async function analyzePage(input: {
  organizationId: string;
  project: { locationCode: number; languageCode: string };
  data: OnPageInput;
}): Promise<OnPageAnalysis> {
  const { data, project } = input;
  const page = await OnPageRepository.getAuditPage({
    projectId: data.projectId,
    auditId: data.auditId,
    pageUrl: data.pageUrl,
  });
  if (!page)
    throw new AppError("NOT_FOUND", "Página não encontrada na auditoria");

  const locationCode = data.locationCode ?? project.locationCode;
  const languageCode = data.languageCode ?? project.languageCode;
  // Cached only: no paid SERP/backlink call and no fetching of competitor pages.
  const serpItems = await PersonalDifficultyRepository.getCachedSerpItems({
    organizationId: input.organizationId,
    projectId: data.projectId,
    keyword: data.keyword,
    locationCode,
    languageCode,
    locationName: data.locationName,
  });
  const ownBacklinks =
    (await PersonalDifficultyRepository.getLatestBacklinkSnapshot(
      data.projectId,
      page.startUrl,
    )) ??
    (await PersonalDifficultyRepository.getCachedBacklinksProfile({
      organizationId: input.organizationId,
      projectId: data.projectId,
      domain: page.startUrl,
      locationCode,
      languageCode,
    }));

  const notes: string[] = [];
  if (serpItems.length === 0) {
    notes.push(
      "Nenhuma SERP em cache para este termo e mercado; analise o termo em Pesquisa de palavras-chave antes para habilitar a comparação.",
    );
  }

  return {
    pageUrl: page.url,
    keyword: data.keyword,
    serpCovered: serpItems.filter((i) => i.rank <= 10).length,
    recommendations: buildRecommendations({
      keyword: data.keyword,
      targetDomain: page.startUrl,
      page,
      serpItems,
      ownBacklinks,
    }),
    notes,
  };
}

export const OnPageService = { analyzePage };
