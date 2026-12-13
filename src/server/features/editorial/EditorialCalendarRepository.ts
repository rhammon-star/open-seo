import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  editorialCalendarItems,
  keywordMetrics,
  member,
  savedKeywordTagAssignments,
  savedKeywordTags,
  savedKeywords,
  user,
} from "@/db/schema";
import { TOPIC_TAG_NAME } from "@/shared/topicResearch";

// Every query filters on project_id: callers authorize the projectId they were
// given, so a guessed savedKeywordId from another project must not resolve.

/** Saved topics of the project with their trend and calendar slot, if any. */
async function listTopics(projectId: string) {
  return db
    .select({
      savedKeywordId: savedKeywords.id,
      keyword: savedKeywords.keyword,
      monthlySearches: keywordMetrics.monthlySearches,
      itemId: editorialCalendarItems.id,
      scheduledDate: editorialCalendarItems.scheduledDate,
      status: editorialCalendarItems.status,
      assigneeUserId: editorialCalendarItems.assigneeUserId,
      targetUrl: editorialCalendarItems.targetUrl,
    })
    .from(savedKeywords)
    .innerJoin(
      savedKeywordTagAssignments,
      eq(savedKeywordTagAssignments.savedKeywordId, savedKeywords.id),
    )
    .innerJoin(
      savedKeywordTags,
      and(
        eq(savedKeywordTags.id, savedKeywordTagAssignments.tagId),
        eq(savedKeywordTags.projectId, projectId),
        eq(savedKeywordTags.name, TOPIC_TAG_NAME),
      ),
    )
    .leftJoin(
      keywordMetrics,
      and(
        eq(keywordMetrics.projectId, savedKeywords.projectId),
        eq(keywordMetrics.keyword, savedKeywords.keyword),
        eq(keywordMetrics.locationCode, savedKeywords.locationCode),
        eq(keywordMetrics.languageCode, savedKeywords.languageCode),
      ),
    )
    .leftJoin(
      editorialCalendarItems,
      eq(editorialCalendarItems.savedKeywordId, savedKeywords.id),
    )
    .where(eq(savedKeywords.projectId, projectId))
    .orderBy(asc(savedKeywords.keyword), asc(savedKeywords.id));
}

async function findSavedKeyword(projectId: string, savedKeywordId: string) {
  const [row] = await db
    .select({ id: savedKeywords.id, keyword: savedKeywords.keyword })
    .from(savedKeywords)
    .where(
      and(
        eq(savedKeywords.id, savedKeywordId),
        eq(savedKeywords.projectId, projectId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function upsertItem(params: {
  id: string;
  projectId: string;
  savedKeywordId: string;
  scheduledDate: string;
  status: string;
  assigneeUserId: string | null;
  targetUrl: string | null;
}) {
  // Stamped here: the two dialects' column defaults render different formats.
  const now = new Date().toISOString();
  await db
    .insert(editorialCalendarItems)
    .values({ ...params, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: editorialCalendarItems.savedKeywordId,
      set: {
        scheduledDate: params.scheduledDate,
        status: params.status,
        assigneeUserId: params.assigneeUserId,
        targetUrl: params.targetUrl,
        updatedAt: now,
      },
    });
}

async function deleteItem(projectId: string, savedKeywordId: string) {
  await db
    .delete(editorialCalendarItems)
    .where(
      and(
        eq(editorialCalendarItems.projectId, projectId),
        eq(editorialCalendarItems.savedKeywordId, savedKeywordId),
      ),
    );
}

/** People who can own a topic: the members of the project's organization. */
async function listMembers(organizationId: string) {
  return db
    .select({ userId: user.id, name: user.name, email: user.email })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, organizationId))
    .orderBy(asc(user.name), asc(user.id));
}

export const EditorialCalendarRepository = {
  listTopics,
  findSavedKeyword,
  upsertItem,
  deleteItem,
  listMembers,
};
