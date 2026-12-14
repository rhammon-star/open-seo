import {
  and,
  asc,
  count,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import { chunk } from "remeda";
import { db } from "@/db";
import { DB_BATCH_SIZE, runBatch } from "@/db/runBatch";
import {
  opportunityRecommendationMonths,
  opportunityRecommendations,
} from "@/db/schema";
import type { RecommendationStatus } from "@/types/schemas/opportunities";

export type RecommendationMonthRow =
  typeof opportunityRecommendationMonths.$inferSelect;
export type RecommendationInsert = Omit<
  typeof opportunityRecommendations.$inferInsert,
  "id" | "projectId" | "status" | "seenAt" | "statusChangedAt" | "createdAt"
>;
export type RecommendationRow = typeof opportunityRecommendations.$inferSelect;

// 11 bound columns per row; D1 caps a statement at ~100 parameters (8 * 11 = 88).
const ROWS_PER_STATEMENT = 8;

async function getMonth(projectId: string, month: string) {
  const [row] = await db
    .select()
    .from(opportunityRecommendationMonths)
    .where(
      and(
        eq(opportunityRecommendationMonths.projectId, projectId),
        eq(opportunityRecommendationMonths.month, month),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * Writes a month's recommendations idempotently: upserts by key, keeps each
 * recommendation's status and seen date, and drops open ones the new
 * comparison no longer backs.
 */
async function saveMonth(
  meta: Omit<RecommendationMonthRow, "generatedAt">,
  rows: RecommendationInsert[],
) {
  const { projectId, month } = meta;
  const now = new Date().toISOString();
  await runBatch((tx) => [
    tx
      .insert(opportunityRecommendationMonths)
      .values({ ...meta, generatedAt: now })
      .onConflictDoUpdate({
        target: [
          opportunityRecommendationMonths.projectId,
          opportunityRecommendationMonths.month,
        ],
        set: {
          days: meta.days,
          periodStart: meta.periodStart,
          periodEnd: meta.periodEnd,
          duplicates: meta.duplicates,
          withoutEvidence: meta.withoutEvidence,
          generatedAt: now,
        },
      }),
  ]);
  // Filtered here: a NOT IN over a whole month would pass D1's parameter cap.
  const kept = new Set(rows.map((row) => row.key));
  const open = await db
    .select({ key: opportunityRecommendations.key })
    .from(opportunityRecommendations)
    .where(
      and(
        eq(opportunityRecommendations.projectId, projectId),
        eq(opportunityRecommendations.month, month),
        eq(opportunityRecommendations.status, "open"),
      ),
    );
  const stale = open.filter((row) => !kept.has(row.key));
  for (const part of chunk(stale, DB_BATCH_SIZE))
    await db.delete(opportunityRecommendations).where(
      and(
        eq(opportunityRecommendations.projectId, projectId),
        inArray(
          opportunityRecommendations.key,
          part.map((row) => row.key),
        ),
      ),
    );
  for (const statements of chunk(
    chunk(rows, ROWS_PER_STATEMENT),
    DB_BATCH_SIZE,
  ))
    await runBatch((tx) =>
      statements.map((part) =>
        tx
          .insert(opportunityRecommendations)
          .values(
            part.map((row) => ({
              ...row,
              id: crypto.randomUUID(),
              projectId,
              createdAt: now,
            })),
          )
          .onConflictDoUpdate({
            target: [
              opportunityRecommendations.projectId,
              opportunityRecommendations.key,
            ],
            set: {
              term: sql`excluded.term`,
              url: sql`excluded.url`,
              gap: sql`excluded.gap`,
              clicks: sql`excluded.clicks`,
              position: sql`excluded.position`,
              aiAnswers: sql`excluded.ai_answers`,
              aiCitations: sql`excluded.ai_citations`,
            },
          }),
      ),
    );
}

async function countMonth(projectId: string, month: string, upTo?: string) {
  const [row] = await db
    .select({ total: count() })
    .from(opportunityRecommendations)
    .where(
      and(
        eq(opportunityRecommendations.projectId, projectId),
        eq(opportunityRecommendations.month, month),
        upTo === undefined
          ? undefined
          : lte(opportunityRecommendations.key, upTo),
      ),
    );
  return row?.total ?? 0;
}

/** The month's recommendations after `cursor`, in key order. */
async function listBatch(
  projectId: string,
  month: string,
  cursor: string | undefined,
  limit: number,
) {
  return db
    .select()
    .from(opportunityRecommendations)
    .where(
      and(
        eq(opportunityRecommendations.projectId, projectId),
        eq(opportunityRecommendations.month, month),
        cursor === undefined
          ? undefined
          : gt(opportunityRecommendations.key, cursor),
      ),
    )
    .orderBy(asc(opportunityRecommendations.key))
    .limit(limit);
}

/** Stamps the first time each recommendation was served. */
async function markSeen(projectId: string, keys: string[], seenAt: string) {
  for (const part of chunk(keys, DB_BATCH_SIZE))
    await db
      .update(opportunityRecommendations)
      .set({ seenAt })
      .where(
        and(
          eq(opportunityRecommendations.projectId, projectId),
          inArray(opportunityRecommendations.key, part),
          isNull(opportunityRecommendations.seenAt),
        ),
      );
}

/** Returns false when the key is not one of the project's recommendations. */
async function setStatus(
  projectId: string,
  key: string,
  status: RecommendationStatus,
) {
  const updated = await db
    .update(opportunityRecommendations)
    .set({ status, statusChangedAt: new Date().toISOString() })
    .where(
      and(
        eq(opportunityRecommendations.projectId, projectId),
        eq(opportunityRecommendations.key, key),
      ),
    )
    .returning({ key: opportunityRecommendations.key });
  return updated.length > 0;
}

export const RecommendationRepository = {
  getMonth,
  saveMonth,
  countMonth,
  listBatch,
  markSeen,
  setStatus,
} as const;
