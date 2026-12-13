import { sql } from "drizzle-orm";
import { index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { projects, savedKeywords } from "./app.schema";

// Timestamps are stored as *text* (same column shape as the SQLite schema).
const isoNow = sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

// Postgres mirror of editorial_calendar_items. Column notes: see
// ../editorial.schema.ts.
export const editorialCalendarItems = pgTable(
  "editorial_calendar_items",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    savedKeywordId: text("saved_keyword_id")
      .notNull()
      .references(() => savedKeywords.id, { onDelete: "cascade" }),
    scheduledDate: text("scheduled_date").notNull(),
    status: text("status").notNull(),
    assigneeUserId: text("assignee_user_id"),
    targetUrl: text("target_url"),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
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
