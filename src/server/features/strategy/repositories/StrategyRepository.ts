import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import {
  savedKeywords,
  strategyGroupKeywords,
  strategyGroups,
} from "@/db/schema";
import type {
  StrategyGroupStatus,
  StrategyGroupingBasis,
  StrategyIntent,
  StrategyPageType,
  StrategyTargetType,
} from "@/types/schemas/strategy";

export type StrategyGroupRow = typeof strategyGroups.$inferSelect;
export type StrategyGroupKeywordRow = typeof strategyGroupKeywords.$inferSelect;

export type StrategyGroupWriteInput = {
  id: string;
  projectId: string;
  name: string;
  intent: StrategyIntent;
  pageType: StrategyPageType;
  targetType: StrategyTargetType;
  targetUrl: string | null;
  normalizedTargetUrl: string | null;
  status: StrategyGroupStatus;
  notes: string | null;
  groupingBasis: StrategyGroupingBasis;
  serpOverlapScore: number | null;
  keywordIds: string[];
  primaryKeywordId: string | null;
};

const QUERY_CHUNK_SIZE = 80;
const MEMBER_INSERT_CHUNK_SIZE = 15;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function listGroupsWithMembers(projectId: string): Promise<{
  groups: StrategyGroupRow[];
  members: StrategyGroupKeywordRow[];
}> {
  const [groups, members] = await Promise.all([
    db
      .select()
      .from(strategyGroups)
      .where(eq(strategyGroups.projectId, projectId))
      .orderBy(desc(strategyGroups.updatedAt), desc(strategyGroups.createdAt)),
    db
      .select()
      .from(strategyGroupKeywords)
      .where(eq(strategyGroupKeywords.projectId, projectId)),
  ]);
  return { groups, members };
}

async function getGroupById(
  projectId: string,
  groupId: string,
): Promise<StrategyGroupRow | null> {
  const [row] = await db
    .select()
    .from(strategyGroups)
    .where(
      and(
        eq(strategyGroups.projectId, projectId),
        eq(strategyGroups.id, groupId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function findProjectSavedKeywordIds(
  projectId: string,
  candidateIds: string[],
): Promise<Set<string>> {
  const uniqueIds = [...new Set(candidateIds)];
  const owned = new Set<string>();
  for (const idChunk of chunk(uniqueIds, QUERY_CHUNK_SIZE)) {
    const rows = await db
      .select({ id: savedKeywords.id })
      .from(savedKeywords)
      .where(
        and(
          eq(savedKeywords.projectId, projectId),
          inArray(savedKeywords.id, idChunk),
        ),
      );
    for (const row of rows) owned.add(row.id);
  }
  return owned;
}

async function upsertGroupWithKeywords(
  input: StrategyGroupWriteInput,
  isUpdate: boolean,
): Promise<void> {
  const now = new Date().toISOString();
  const uniqueKeywordIds = [...new Set(input.keywordIds)];

  await runBatch((tx) => {
    const statements: Promise<unknown>[] = [];

    if (isUpdate) {
      statements.push(
        tx
          .update(strategyGroups)
          .set({
            name: input.name,
            intent: input.intent,
            pageType: input.pageType,
            targetType: input.targetType,
            targetUrl: input.targetUrl,
            normalizedTargetUrl: input.normalizedTargetUrl,
            status: input.status,
            notes: input.notes,
            groupingBasis: input.groupingBasis,
            serpOverlapScore: input.serpOverlapScore,
            updatedAt: now,
          })
          .where(
            and(
              eq(strategyGroups.projectId, input.projectId),
              eq(strategyGroups.id, input.id),
            ),
          ),
      );
    } else {
      statements.push(
        tx.insert(strategyGroups).values({
          id: input.id,
          projectId: input.projectId,
          name: input.name,
          intent: input.intent,
          pageType: input.pageType,
          targetType: input.targetType,
          targetUrl: input.targetUrl,
          normalizedTargetUrl: input.normalizedTargetUrl,
          status: input.status,
          notes: input.notes,
          groupingBasis: input.groupingBasis,
          serpOverlapScore: input.serpOverlapScore,
          createdAt: now,
          updatedAt: now,
        }),
      );
    }

    statements.push(
      tx
        .delete(strategyGroupKeywords)
        .where(
          and(
            eq(strategyGroupKeywords.projectId, input.projectId),
            eq(strategyGroupKeywords.groupId, input.id),
          ),
        ),
    );

    for (const idChunk of chunk(uniqueKeywordIds, QUERY_CHUNK_SIZE)) {
      statements.push(
        tx
          .delete(strategyGroupKeywords)
          .where(
            and(
              eq(strategyGroupKeywords.projectId, input.projectId),
              inArray(strategyGroupKeywords.savedKeywordId, idChunk),
            ),
          ),
      );
    }

    const primaryId = input.primaryKeywordId ?? uniqueKeywordIds[0] ?? null;
    for (const idChunk of chunk(uniqueKeywordIds, MEMBER_INSERT_CHUNK_SIZE)) {
      statements.push(
        tx.insert(strategyGroupKeywords).values(
          idChunk.map((savedKeywordId) => ({
            id: crypto.randomUUID(),
            projectId: input.projectId,
            groupId: input.id,
            savedKeywordId,
            isPrimary: savedKeywordId === primaryId,
            createdAt: now,
          })),
        ),
      );
    }

    return statements;
  });
}

async function createGroupsBatch(
  groups: StrategyGroupWriteInput[],
): Promise<void> {
  if (groups.length === 0) return;
  const now = new Date().toISOString();
  const projectId = groups[0].projectId;
  const allKeywordIds = [...new Set(groups.flatMap((g) => g.keywordIds))];

  await runBatch((tx) => {
    const statements: Promise<unknown>[] = groups.map((group) =>
      tx.insert(strategyGroups).values({
        id: group.id,
        projectId: group.projectId,
        name: group.name,
        intent: group.intent,
        pageType: group.pageType,
        targetType: group.targetType,
        targetUrl: group.targetUrl,
        normalizedTargetUrl: group.normalizedTargetUrl,
        status: group.status,
        notes: group.notes,
        groupingBasis: group.groupingBasis,
        serpOverlapScore: group.serpOverlapScore,
        createdAt: now,
        updatedAt: now,
      }),
    );

    for (const idChunk of chunk(allKeywordIds, QUERY_CHUNK_SIZE)) {
      statements.push(
        tx
          .delete(strategyGroupKeywords)
          .where(
            and(
              eq(strategyGroupKeywords.projectId, projectId),
              inArray(strategyGroupKeywords.savedKeywordId, idChunk),
            ),
          ),
      );
    }

    const memberRows = groups.flatMap((group) => {
      const uniqueIds = [...new Set(group.keywordIds)];
      const primaryId = group.primaryKeywordId ?? uniqueIds[0] ?? null;
      return uniqueIds.map((savedKeywordId) => ({
        id: crypto.randomUUID(),
        projectId: group.projectId,
        groupId: group.id,
        savedKeywordId,
        isPrimary: savedKeywordId === primaryId,
        createdAt: now,
      }));
    });

    for (const rowChunk of chunk(memberRows, MEMBER_INSERT_CHUNK_SIZE)) {
      statements.push(tx.insert(strategyGroupKeywords).values(rowChunk));
    }

    return statements;
  });
}

async function deleteGroup(
  projectId: string,
  groupId: string,
): Promise<boolean> {
  const deleted = await db
    .delete(strategyGroups)
    .where(
      and(
        eq(strategyGroups.projectId, projectId),
        eq(strategyGroups.id, groupId),
      ),
    )
    .returning({ id: strategyGroups.id });
  return deleted.length > 0;
}

async function moveKeyword(input: {
  projectId: string;
  savedKeywordId: string;
  targetGroupId: string | null;
}): Promise<void> {
  const now = new Date().toISOString();
  await runBatch((tx) => {
    const statements: Promise<unknown>[] = [
      tx
        .delete(strategyGroupKeywords)
        .where(
          and(
            eq(strategyGroupKeywords.projectId, input.projectId),
            eq(strategyGroupKeywords.savedKeywordId, input.savedKeywordId),
          ),
        ),
    ];

    if (input.targetGroupId) {
      statements.push(
        tx.insert(strategyGroupKeywords).values({
          id: crypto.randomUUID(),
          projectId: input.projectId,
          groupId: input.targetGroupId,
          savedKeywordId: input.savedKeywordId,
          isPrimary: false,
          createdAt: now,
        }),
        tx
          .update(strategyGroups)
          .set({ updatedAt: now })
          .where(
            and(
              eq(strategyGroups.projectId, input.projectId),
              eq(strategyGroups.id, input.targetGroupId),
            ),
          ),
      );
    }

    return statements;
  });
}

export const StrategyRepository = {
  listGroupsWithMembers,
  getGroupById,
  findProjectSavedKeywordIds,
  upsertGroupWithKeywords,
  createGroupsBatch,
  deleteGroup,
  moveKeyword,
} as const;
