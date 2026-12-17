import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { chunk } from "remeda";
import { db } from "@/db";
import { DB_BATCH_SIZE, runBatch } from "@/db/runBatch";
import { actionPlanItems, actionPlanItemUrls } from "@/db/schema";
import type {
  ActionPlanCandidate,
  ActionPlanKind,
  ActionPlanStatus,
} from "@/types/schemas/actionPlan";

export type ActionPlanRow = typeof actionPlanItems.$inferSelect;
export type ActionPlanUrlRow = typeof actionPlanItemUrls.$inferSelect;

type Keyed = ActionPlanCandidate & { key: string };

async function listKeys(projectId: string) {
  return db
    .select({
      id: actionPlanItems.id,
      key: actionPlanItems.key,
      number: actionPlanItems.number,
      status: actionPlanItems.status,
    })
    .from(actionPlanItems)
    .where(eq(actionPlanItems.projectId, projectId));
}

/**
 * Upserts the refreshed items by key without touching their status, replaces
 * their URL rows, and dismisses `todo` items of the refreshed kinds that the
 * analyses no longer produce. Items already queued or worked on are kept.
 */
async function saveRefresh(input: {
  projectId: string;
  items: Keyed[];
  refreshedKinds: ActionPlanKind[];
  now: string;
}) {
  const existing = new Map(
    (await listKeys(input.projectId)).map((row) => [row.key, row]),
  );
  const seen = new Set(input.items.map((item) => item.key));
  const stale = [...existing.values()].filter(
    (row) =>
      row.status === "todo" &&
      !seen.has(row.key) &&
      input.refreshedKinds.some((kind) => row.key.startsWith(`${kind}|`)),
  );

  // New items continue the project's sequence; numbers are never reused.
  let lastNumber = Math.max(0, ...[...existing.values()].map((r) => r.number));
  let added = 0;
  const ids = input.items.map((item) => {
    const id = existing.get(item.key)?.id;
    if (id) return id;
    added++;
    return crypto.randomUUID();
  });

  await runBatch((tx) => {
    const statements: Promise<unknown>[] = [];
    input.items.forEach((item, index) => {
      const id = ids[index] ?? "";
      const values = {
        kind: item.kind,
        title: item.title,
        action: item.action,
        targetUrl: item.targetUrl,
        term: item.term,
        evidence: item.evidence,
        position: item.position,
        impressions: item.impressions,
        clicks: item.clicks,
        ctr: item.ctr,
        score: item.score,
        lastSeenAt: input.now,
      };
      statements.push(
        existing.has(item.key)
          ? tx
              .update(actionPlanItems)
              .set(values)
              .where(eq(actionPlanItems.id, id))
          : tx.insert(actionPlanItems).values({
              ...values,
              id,
              number: ++lastNumber,
              projectId: input.projectId,
              key: item.key,
            }),
        tx.delete(actionPlanItemUrls).where(eq(actionPlanItemUrls.itemId, id)),
      );
      for (const url of item.urls)
        statements.push(
          tx
            .insert(actionPlanItemUrls)
            .values({ itemId: id, ...url })
            .onConflictDoNothing(),
        );
    });
    for (const staleIds of chunk(
      stale.map((row) => row.id),
      // The SET clause also binds status and statusChangedAt.
      DB_BATCH_SIZE - 2,
    ))
      statements.push(
        tx
          .update(actionPlanItems)
          .set({ status: "dismissed", statusChangedAt: input.now })
          .where(inArray(actionPlanItems.id, staleIds)),
      );
    return statements;
  });

  return {
    added,
    updated: input.items.length - added,
    autoDismissed: stale.length,
  };
}

async function listItems(input: {
  projectId: string;
  kind?: ActionPlanKind;
  status?: ActionPlanStatus[];
}) {
  return db
    .select()
    .from(actionPlanItems)
    .where(
      and(
        eq(actionPlanItems.projectId, input.projectId),
        input.kind ? eq(actionPlanItems.kind, input.kind) : undefined,
        input.status?.length
          ? inArray(actionPlanItems.status, input.status)
          : undefined,
      ),
    )
    .orderBy(desc(actionPlanItems.score), asc(actionPlanItems.createdAt));
}

async function listUrls(itemIds: string[]) {
  if (!itemIds.length) return [];
  const rows: ActionPlanUrlRow[] = [];
  for (const ids of chunk(itemIds, DB_BATCH_SIZE))
    rows.push(
      ...(await db
        .select()
        .from(actionPlanItemUrls)
        .where(inArray(actionPlanItemUrls.itemId, ids))),
    );
  return rows;
}

async function getItems(
  projectId: string,
  selector: { itemIds?: string[]; numbers?: number[] },
) {
  const ids = selector.itemIds ?? [];
  const numbers = selector.numbers ?? [];
  return db
    .select()
    .from(actionPlanItems)
    .where(
      and(
        eq(actionPlanItems.projectId, projectId),
        or(
          ids.length ? inArray(actionPlanItems.id, ids) : undefined,
          numbers.length ? inArray(actionPlanItems.number, numbers) : undefined,
        ),
      ),
    );
}

async function updateStatus(
  updates: {
    id: string;
    projectId: string;
    values: Partial<
      Pick<
        ActionPlanRow,
        | "status"
        | "queuedRef"
        | "statusChangedAt"
        | "doneAt"
        | "baselinePosition"
        | "baselineCtr"
        | "baselineClicks"
      >
    >;
  }[],
) {
  await runBatch((tx) =>
    updates.map((update) =>
      tx
        .update(actionPlanItems)
        .set(update.values)
        .where(
          and(
            eq(actionPlanItems.id, update.id),
            eq(actionPlanItems.projectId, update.projectId),
          ),
        ),
    ),
  );
}

export const ActionPlanRepository = {
  saveRefresh,
  listItems,
  listUrls,
  getItems,
  updateStatus,
} as const;
