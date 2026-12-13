import { and, eq, gte, isNotNull, lt, notInArray } from "drizzle-orm";
import { db } from "@/db";
import {
  aiMatches,
  aiObservations,
  aiPrompts,
  aiRuns,
  aiSources,
  aiTrackers,
} from "@/db/schema";

type AiWindow = { projectId: string; since: string; until: string };

function answeredIn({ projectId, since, until }: AiWindow) {
  return and(
    eq(aiRuns.projectId, projectId),
    notInArray(aiRuns.status, ["queued", "running"]),
    gte(aiRuns.createdAt, since),
    lt(aiRuns.createdAt, until),
    eq(aiObservations.status, "completed"),
    eq(aiObservations.branded, false),
    isNotNull(aiObservations.answerMarkdown),
  );
}

/** Answered, unbranded AI collections of the project's finished runs in the window. */
async function listAiAnswers(scope: AiWindow) {
  return db
    .select({
      observationId: aiObservations.id,
      promptId: aiPrompts.id,
      promptText: aiPrompts.text,
      topic: aiPrompts.topic,
    })
    .from(aiObservations)
    .innerJoin(aiRuns, eq(aiRuns.id, aiObservations.runId))
    .innerJoin(aiPrompts, eq(aiPrompts.id, aiObservations.promptId))
    .where(answeredIn(scope));
}

/** Brand results of those answers. */
async function listAiBrands(scope: AiWindow) {
  return db
    .select({
      observationId: aiMatches.observationId,
      domain: aiMatches.domain,
      own: aiMatches.own,
      mentioned: aiMatches.mentioned,
      cited: aiMatches.cited,
    })
    .from(aiMatches)
    .innerJoin(aiObservations, eq(aiObservations.id, aiMatches.observationId))
    .innerJoin(aiRuns, eq(aiRuns.id, aiObservations.runId))
    .where(answeredIn(scope));
}

/** Pages cited by those answers. */
async function listAiSources(scope: AiWindow) {
  return db
    .select({
      observationId: aiSources.observationId,
      url: aiSources.url,
      domain: aiSources.domain,
    })
    .from(aiSources)
    .innerJoin(aiObservations, eq(aiObservations.id, aiSources.observationId))
    .innerJoin(aiRuns, eq(aiRuns.id, aiObservations.runId))
    .where(answeredIn(scope));
}

/** Collection market of the project's AI tracker, if any. */
async function getAiMarket(projectId: string) {
  const [row] = await db
    .select({
      locationCode: aiTrackers.locationCode,
      languageCode: aiTrackers.languageCode,
    })
    .from(aiTrackers)
    .where(eq(aiTrackers.projectId, projectId))
    .limit(1);
  return row ?? null;
}

export const SeoGeoRepository = {
  listAiAnswers,
  listAiBrands,
  listAiSources,
  getAiMarket,
} as const;
