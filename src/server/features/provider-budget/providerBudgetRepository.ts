import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { providerBudgetUsage } from "@/db/schema";

/**
 * Adds `micros` to a period's spend only if the total stays within
 * `limitMicros`. One conditional UPDATE, so concurrent reservations on the same
 * row cannot both pass on a stale reading (same on D1 and Postgres).
 */
async function tryAdd(
  provider: string,
  period: string,
  micros: number,
  limitMicros: number,
): Promise<boolean> {
  await db
    .insert(providerBudgetUsage)
    .values({ provider, period, usedMicros: 0 })
    .onConflictDoNothing();
  const rows = await db
    .update(providerBudgetUsage)
    .set({ usedMicros: sql`${providerBudgetUsage.usedMicros} + ${micros}` })
    .where(
      and(
        eq(providerBudgetUsage.provider, provider),
        eq(providerBudgetUsage.period, period),
        sql`${providerBudgetUsage.usedMicros} + ${micros} <= ${limitMicros}`,
      ),
    )
    .returning({ usedMicros: providerBudgetUsage.usedMicros });
  return rows.length > 0;
}

/** Unconditional adjustment (settle to real cost, or release a reservation). */
async function adjust(provider: string, period: string, deltaMicros: number) {
  if (deltaMicros === 0) return;
  await db
    .update(providerBudgetUsage)
    .set({
      // CASE, not max()/GREATEST(): portable across SQLite and Postgres.
      usedMicros: sql`CASE WHEN ${providerBudgetUsage.usedMicros} + ${deltaMicros} < 0 THEN 0 ELSE ${providerBudgetUsage.usedMicros} + ${deltaMicros} END`,
    })
    .where(
      and(
        eq(providerBudgetUsage.provider, provider),
        eq(providerBudgetUsage.period, period),
      ),
    );
}

async function getUsed(provider: string, period: string): Promise<number> {
  const rows = await db
    .select({ usedMicros: providerBudgetUsage.usedMicros })
    .from(providerBudgetUsage)
    .where(
      and(
        eq(providerBudgetUsage.provider, provider),
        eq(providerBudgetUsage.period, period),
      ),
    );
  return rows[0]?.usedMicros ?? 0;
}

export const providerBudgetRepository = { tryAdd, adjust, getUsed };
