import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { projects, savedKeywords } from "./app.schema";

// ============================================================================
// Editorial calendar: a topic (a saved keyword tagged "Pauta") placed on a
// date, with a status, an optional owner from the project's organization and
// the URL it is expected to publish at. One slot per topic: moving a topic
// rewrites its date.
// ============================================================================

export const editorialCalendarItems = sqliteTable(
  "editorial_calendar_items",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    savedKeywordId: text("saved_keyword_id")
      .notNull()
      .references(() => savedKeywords.id, { onDelete: "cascade" }),
    // Calendar day, YYYY-MM-DD. No time or zone: a publication day.
    scheduledDate: text("scheduled_date").notNull(),
    // One of EDITORIAL_STATUSES (src/shared/editorial.ts).
    status: text("status").notNull(),
    // Better Auth user id of an organization member; null = unassigned. No FK:
    // the member can leave and the slot keeps the id until reassigned.
    assigneeUserId: text("assignee_user_id"),
    targetUrl: text("target_url"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [
    uniqueIndex("editorial_calendar_items_saved_keyword_idx").on(
      table.savedKeywordId,
    ),
    index("editorial_calendar_items_project_date_idx").on(
      table.projectId,
      table.scheduledDate,
    ),
  ],
);
