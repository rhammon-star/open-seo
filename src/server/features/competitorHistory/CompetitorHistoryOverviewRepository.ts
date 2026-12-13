import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  competitorSeriesPoints,
  projectCompetitors,
  savedKeywordTagAssignments,
  savedKeywordTags,
  savedKeywords,
} from "@/db/schema";
import { SavedKeywordTagsRepository } from "@/server/features/keywords/repositories/SavedKeywordTagsRepository";
import { normalizeGapKeyword } from "@/shared/keywordGap";
import type { CompetitorTermGroupOption } from "@/types/schemas/competitorHistory";
import type { KeywordGapDevice } from "@/types/schemas/keywordGap";

async function listCapturedDates(input: {
  projectId: string;
  locationCode: number;
  languageCode: string;
  device: KeywordGapDevice;
}): Promise<string[]> {
  const rows = await db
    .selectDistinct({ capturedDate: competitorSeriesPoints.capturedDate })
    .from(competitorSeriesPoints)
    .where(
      and(
        eq(competitorSeriesPoints.projectId, input.projectId),
        eq(competitorSeriesPoints.locationCode, input.locationCode),
        eq(
          competitorSeriesPoints.languageCode,
          input.languageCode.trim().toLowerCase(),
        ),
        eq(competitorSeriesPoints.device, input.device),
      ),
    )
    .orderBy(asc(competitorSeriesPoints.capturedDate));

  return rows.map((row) => row.capturedDate);
}

async function listSeriesDomains(input: {
  projectId: string;
  locationCode: number;
  languageCode: string;
  device: KeywordGapDevice;
}): Promise<string[]> {
  const rows = await db
    .selectDistinct({ domain: competitorSeriesPoints.domain })
    .from(competitorSeriesPoints)
    .where(
      and(
        eq(competitorSeriesPoints.projectId, input.projectId),
        eq(competitorSeriesPoints.locationCode, input.locationCode),
        eq(
          competitorSeriesPoints.languageCode,
          input.languageCode.trim().toLowerCase(),
        ),
        eq(competitorSeriesPoints.device, input.device),
      ),
    )
    .orderBy(asc(competitorSeriesPoints.domain));

  return rows.map((row) => row.domain);
}

async function listProjectCompetitors(
  projectId: string,
): Promise<Array<{ domain: string; name: string | null }>> {
  return db
    .select({
      domain: projectCompetitors.domain,
      name: projectCompetitors.name,
    })
    .from(projectCompetitors)
    .where(eq(projectCompetitors.projectId, projectId))
    .orderBy(asc(projectCompetitors.domain));
}

async function listTermGroups(
  projectId: string,
): Promise<CompetitorTermGroupOption[]> {
  const tags =
    await SavedKeywordTagsRepository.listSavedKeywordTagsByProject(projectId);
  return tags.map((tag) => ({
    id: tag.id,
    name: tag.name,
    color: tag.color,
    keywordCount: tag.keywordCount,
  }));
}

async function listTagNormalizedKeywords(
  projectId: string,
  tagId: string,
): Promise<Set<string>> {
  const rows = await db
    .select({ keyword: savedKeywords.keyword })
    .from(savedKeywordTagAssignments)
    .innerJoin(
      savedKeywordTags,
      eq(savedKeywordTags.id, savedKeywordTagAssignments.tagId),
    )
    .innerJoin(
      savedKeywords,
      eq(savedKeywords.id, savedKeywordTagAssignments.savedKeywordId),
    )
    .where(
      and(
        eq(savedKeywordTags.projectId, projectId),
        eq(savedKeywords.projectId, projectId),
        eq(savedKeywordTagAssignments.tagId, tagId),
      ),
    );

  return new Set(
    rows
      .map((row) => normalizeGapKeyword(row.keyword))
      .filter((kw) => kw.length > 0),
  );
}

export const CompetitorHistoryOverviewRepository = {
  listCapturedDates,
  listSeriesDomains,
  listProjectCompetitors,
  listTermGroups,
  listTagNormalizedKeywords,
};
