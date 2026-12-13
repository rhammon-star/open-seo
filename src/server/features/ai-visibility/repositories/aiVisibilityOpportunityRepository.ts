import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { aiMatches, aiObservations, aiRuns, aiSources } from "@/db/schema";

// D1 caps bound parameters per statement; runs are read 20 at a time like the trend.
const CHUNK = 20;

function chunks(ids: string[]) {
  const out: string[][] = [];
  for (let offset = 0; offset < ids.length; offset += CHUNK)
    out.push(ids.slice(offset, offset + CHUNK));
  return out;
}

/** Answered, unbranded collections of the given runs, with their run date. */
async function listAnswers(runIds: string[]) {
  const rows = [];
  for (const ids of chunks(runIds))
    rows.push(
      ...(await db
        .select({
          observationId: aiObservations.id,
          promptId: aiObservations.promptId,
          engine: aiObservations.engine,
          createdAt: aiRuns.createdAt,
        })
        .from(aiObservations)
        .innerJoin(aiRuns, eq(aiRuns.id, aiObservations.runId))
        .where(
          and(
            inArray(aiObservations.runId, ids),
            eq(aiObservations.status, "completed"),
            eq(aiObservations.branded, false),
            isNotNull(aiObservations.answerMarkdown),
          ),
        )),
    );
  return rows;
}

/** Pages cited by the answers of the given runs. */
async function listSources(runIds: string[]) {
  const rows = [];
  for (const ids of chunks(runIds))
    rows.push(
      ...(await db
        .select({
          observationId: aiSources.observationId,
          url: aiSources.url,
          domain: aiSources.domain,
          title: aiSources.title,
        })
        .from(aiSources)
        .innerJoin(
          aiObservations,
          eq(aiObservations.id, aiSources.observationId),
        )
        .where(inArray(aiObservations.runId, ids))),
    );
  return rows;
}

/** Tracked brands of each answer of the given runs. */
async function listBrands(runIds: string[]) {
  const rows = [];
  for (const ids of chunks(runIds))
    rows.push(
      ...(await db
        .select({
          observationId: aiMatches.observationId,
          name: aiMatches.name,
          domain: aiMatches.domain,
          own: aiMatches.own,
        })
        .from(aiMatches)
        .innerJoin(
          aiObservations,
          eq(aiObservations.id, aiMatches.observationId),
        )
        .where(inArray(aiObservations.runId, ids))),
    );
  return rows;
}

export const AiVisibilityOpportunityRepository = {
  listAnswers,
  listSources,
  listBrands,
} as const;
